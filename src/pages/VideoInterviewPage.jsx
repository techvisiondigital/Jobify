import { PrivateDownload } from '../components/PrivateDownload';
import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  MonitorUp,
  MonitorOff,
  Circle,
  Square,
  PhoneCall,
  PhoneOff,
  UploadCloud,
  Copy,
  CheckCircle2,
  Clock,
  Calendar,
  ShieldCheck,
  Radio,
  Sparkles,
  AlertTriangle,
  ExternalLink
} from 'lucide-react';
import { apiRequest, resolveAssetUrl, fetchPrivateAsset } from '../lib/api';
import { useAppState } from '../context/AppStateContext';
import { useToast } from '../context/ToastContext';

const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];

const formatDuration = (secs) => {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

export const VideoInterviewPage = () => {
  const { roomId } = useParams();
  const { currentUser, userRole } = useAppState();
  const { addToast } = useToast();

  const [roomInfo, setRoomInfo] = useState(null);
  const [loadingRoom, setLoadingRoom] = useState(true);
  const [roomError, setRoomError] = useState(null);

  const [inCall, setInCall] = useState(false);
  const [soloMode, setSoloMode] = useState(true);
  const [peerConnected, setPeerConnected] = useState(false);
  const [connectionState, setConnectionState] = useState('Preview Ready');

  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [screenSharing, setScreenSharing] = useState(false);
  const [mediaFallbackNote, setMediaFallbackNote] = useState(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState(null);
  const [recordedPreviewUrl, setRecordedPreviewUrl] = useState(null);
  const [uploadingRecording, setUploadingRecording] = useState(false);
  const [savedRecordingUrl, setSavedRecordingUrl] = useState(null);
  const [savedProvider, setSavedProvider] = useState(null);

  const [playbackUrl, setPlaybackUrl] = useState('');
  useEffect(() => {
    if (!savedRecordingUrl || recordedPreviewUrl) return;
    const controller = new AbortController();
    let url;
    fetchPrivateAsset(savedRecordingUrl, controller.signal).then(value => {
      url = value;
      if (!controller.signal.aborted) setPlaybackUrl(value);
      else if (value.startsWith('blob:')) URL.revokeObjectURL(value);
    }).catch(() => {});
    return () => {
      controller.abort();
      if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
    };
  }, [savedRecordingUrl, recordedPreviewUrl]);

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const localStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const pcRef = useRef(null);
  const recorderRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const signalCursorRef = useRef(0);
  const seenSignalIdsRef = useRef(new Set());
  const peerIdRef = useRef('');
  const syntheticCanvasIntervalRef = useRef(null);
  const currentUserName = currentUser?.name;

  const getPeerId = useCallback(() => {
    if (!peerIdRef.current) {
      peerIdRef.current = `peer-${Math.random().toString(36).slice(2, 10)}`;
    }
    return peerIdRef.current;
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest(`/interviews/${encodeURIComponent(roomId)}`)
      .then((data) => {
        if (!active) return;
        const info = data.interview || data.room || data;
        setRoomInfo(info);
        setRoomError(null);
        if (info?.recordingUrl) {
          setSavedRecordingUrl(info.recordingUrl);
          setSavedProvider(info.storageProvider || info.provider || 'Cloud Storage');
        }
      })
      .catch((err) => {
        if (!active) return;
        setRoomError(err.message || 'Unable to load interview room details');
      })
      .finally(() => {
        if (active) setLoadingRoom(false);
      });
    return () => {
      active = false;
    };
  }, [roomId]);

  // Create synthetic preview stream when browser has no camera/mic or permissions are blocked
  const createSyntheticFallbackStream = useCallback(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    let frame = 0;

    const draw = () => {
      frame += 1;
      const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      grad.addColorStop(0, '#0b0f19');
      grad.addColorStop(1, '#1e31af');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.arc(320 + Math.sin(frame * 0.04) * 30, 180, 72, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(currentUserName || 'Jobify Interview Preview', 320, 175);

      ctx.fillStyle = '#9bbaf9';
      ctx.font = '14px monospace';
      ctx.fillText(`Room: ${roomId} • Solo Preview Stream`, 320, 208);
    };

    draw();
    syntheticCanvasIntervalRef.current = setInterval(draw, 100);
    return canvas.captureStream ? canvas.captureStream(15) : new MediaStream();
  }, [currentUserName, roomId]);

  const acquireLocalMedia = useCallback(async () => {
    if (localStreamRef.current) return localStreamRef.current;

    if (!navigator.mediaDevices?.getUserMedia) {
      setMediaFallbackNote('Camera/Mic API unavailable in this browser — using Solo Preview canvas stream.');
      const fallback = createSyntheticFallbackStream();
      localStreamRef.current = fallback;
      if (localVideoRef.current) localVideoRef.current.srcObject = fallback;
      return fallback;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      setMediaFallbackNote(null);
      localStreamRef.current = stream;
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;
      return stream;
    } catch {
      try {
        const audioOnly = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
        setMediaFallbackNote('Camera unavailable — running Audio + Solo Preview mode.');
        localStreamRef.current = audioOnly;
        return audioOnly;
      } catch {
        setMediaFallbackNote('No physical camera/mic detected or permission denied — active in Solo Preview canvas mode (recording still works!).');
        const fallback = createSyntheticFallbackStream();
        localStreamRef.current = fallback;
        if (localVideoRef.current) localVideoRef.current.srcObject = fallback;
        return fallback;
      }
    }
  }, [createSyntheticFallbackStream]);

  useEffect(() => {
    let mounted = true;
    const initTimer = setTimeout(() => {
      if (mounted) acquireLocalMedia();
    }, 0);
    return () => {
      mounted = false;
      clearTimeout(initTimer);
      if (syntheticCanvasIntervalRef.current) clearInterval(syntheticCanvasIntervalRef.current);
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (pcRef.current) {
        pcRef.current.close();
      }
    };
  }, [acquireLocalMedia]);

  // Keep localVideoRef synced when re-rendered
  useEffect(() => {
    if (localVideoRef.current && localStreamRef.current && !screenSharing) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
  }, [inCall, screenSharing]);

  const sendSignal = useCallback(
    async (type, payload) => {
      try {
        await apiRequest(`/interviews/${encodeURIComponent(roomId)}/signal`, {
          method: 'POST',
          body: JSON.stringify({
            type,
            payload,
            senderId: getPeerId(),
            senderName: currentUserName || userRole || 'Participant'
          })
        });
      } catch {
        // Non-fatal in solo preview mode
      }
    },
    [roomId, currentUserName, userRole, getPeerId]
  );

  const createPeerConnection = useCallback(
    async (stream) => {
      if (pcRef.current) return pcRef.current;
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendSignal('ice', event.candidate);
        }
      };

      pc.ontrack = (event) => {
        if (remoteVideoRef.current && event.streams[0]) {
          remoteVideoRef.current.srcObject = event.streams[0];
        }
        setPeerConnected(true);
        setSoloMode(false);
        setConnectionState('Remote Peer Connected');
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setPeerConnected(true);
          setSoloMode(false);
          setConnectionState('Connected (P2P WebRTC)');
        } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
          setPeerConnected(false);
          setConnectionState('Peer Disconnected — Solo Preview');
        }
      };

      pcRef.current = pc;
      return pc;
    },
    [sendSignal]
  );

  const handleJoinCall = async () => {
    const stream = await acquireLocalMedia();
    setInCall(true);
    setConnectionState('Signaling Ready (Solo Preview until peer joins)');
    const pc = await createPeerConnection(stream);
    await sendSignal('join', { joinedAt: new Date().toISOString() });

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await sendSignal('offer', offer);
      addToast('Joined WebRTC room & broadcasted session offer', 'success');
    } catch {
      addToast('Joined room in Solo Preview mode', 'info');
    }
  };

  const handleLeaveCall = () => {
    if (isRecording) stopRecording();
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    setInCall(false);
    setPeerConnected(false);
    setSoloMode(true);
    setConnectionState('Preview Ready');
    addToast('Left interview call', 'info');
  };

  // Poll signaling messages while in call
  useEffect(() => {
    if (!inCall) return undefined;
    const poll = async () => {
      try {
        const res = await apiRequest(
          `/interviews/${encodeURIComponent(roomId)}/signals?since=${signalCursorRef.current}&peerId=${encodeURIComponent(getPeerId())}`
        );
        const signals = Array.isArray(res) ? res : (res.signals || []);
        for (const sig of signals) {
          if (sig.id && seenSignalIdsRef.current.has(sig.id)) continue;
          if (sig.id) seenSignalIdsRef.current.add(sig.id);
          if (sig.seq && sig.seq > signalCursorRef.current) {
            signalCursorRef.current = sig.seq;
          } else if (sig.createdAt) {
            const ts = Date.parse(sig.createdAt);
            if (!Number.isNaN(ts) && ts > signalCursorRef.current) signalCursorRef.current = ts;
          }

          if (sig.senderId === getPeerId()) continue;
          const stream = await acquireLocalMedia();
          const pc = await createPeerConnection(stream);

          if (sig.type === 'offer' && sig.payload) {
            await pc.setRemoteDescription(new RTCSessionDescription(sig.payload));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await sendSignal('answer', answer);
            setSoloMode(false);
            setConnectionState('Answering Remote Peer...');
          } else if (sig.type === 'answer' && sig.payload) {
            if (pc.signalingState === 'have-local-offer') {
              await pc.setRemoteDescription(new RTCSessionDescription(sig.payload));
            }
            setSoloMode(false);
            setConnectionState('Negotiated WebRTC Session');
          } else if (sig.type === 'ice' && sig.payload) {
            await pc.addIceCandidate(new RTCIceCandidate(sig.payload)).catch(() => {});
          } else if (sig.type === 'join') {
            setConnectionState('Peer Joined — Negotiating...');
            if (pc.signalingState === 'stable') {
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              await sendSignal('offer', offer);
            }
          }
        }
      } catch {
        // Ignore transient polling hiccups
      }
    };

    const interval = setInterval(poll, 2000);
    return () => clearInterval(interval);
  }, [inCall, roomId, acquireLocalMedia, createPeerConnection, sendSignal, getPeerId]);

  const toggleMic = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const audioTracks = stream.getAudioTracks();
    const next = !micEnabled;
    audioTracks.forEach((t) => {
      t.enabled = next;
    });
    setMicEnabled(next);
  };

  const toggleCamera = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const videoTracks = stream.getVideoTracks();
    const next = !camEnabled;
    videoTracks.forEach((t) => {
      t.enabled = next;
    });
    setCamEnabled(next);
  };

  const stopScreenShare = useCallback(() => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    const camTrack = localStreamRef.current?.getVideoTracks()?.[0];
    if (pcRef.current && camTrack) {
      const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) sender.replaceTrack(camTrack).catch(() => {});
    }
    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
    setScreenSharing(false);
  }, []);

  const toggleScreenShare = async () => {
    if (screenSharing) {
      stopScreenShare();
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      addToast('Screen sharing is not supported in this browser.', 'error');
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      screenStreamRef.current = displayStream;
      const screenTrack = displayStream.getVideoTracks()[0];

      if (pcRef.current && screenTrack) {
        const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) await sender.replaceTrack(screenTrack);
      }
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = displayStream;
      }
      setScreenSharing(true);
      screenTrack.onended = () => {
        stopScreenShare();
      };
    } catch {
      addToast('Screen share cancelled.', 'info');
    }
  };

  // Recording timer
  useEffect(() => {
    if (!isRecording) return undefined;
    const timer = setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isRecording]);

  const startRecording = async () => {
    const activeStream = screenSharing && screenStreamRef.current ? screenStreamRef.current : await acquireLocalMedia();
    if (!activeStream || typeof MediaRecorder === 'undefined') {
      addToast('MediaRecorder is unavailable in this browser.', 'error');
      return;
    }

    try {
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
        ? 'video/webm;codecs=vp8,opus'
        : MediaRecorder.isTypeSupported('video/webm')
          ? 'video/webm'
          : '';
      const recorder = mimeType
        ? new MediaRecorder(activeStream, { mimeType })
        : new MediaRecorder(activeStream);

      recordedChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) recordedChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
        setRecordedBlob(blob);
        if (recordedPreviewUrl) URL.revokeObjectURL(recordedPreviewUrl);
        setRecordedPreviewUrl(URL.createObjectURL(blob));
      };

      recorder.start(1000);
      recorderRef.current = recorder;
      setRecordingSeconds(0);
      setIsRecording(true);
      addToast('Recording started (WebM capture active)', 'info');
    } catch (err) {
      addToast(err.message || 'Unable to start MediaRecorder', 'error');
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setIsRecording(false);
    addToast('Recording stopped — ready to preview or save to cloud storage.', 'success');
  };

  const handleUploadRecording = async () => {
    if (!recordedBlob) return;
    setUploadingRecording(true);
    try {
      const formData = new FormData();
      const file = new File([recordedBlob], `interview-${roomId}-${Date.now()}.webm`, {
        type: 'video/webm'
      });
      formData.append('recording', file);
      formData.append('durationSeconds', String(recordingSeconds));

      const res = await apiRequest(`/interviews/${encodeURIComponent(roomId)}/recording`, {
        method: 'POST',
        body: formData
      });
      const url = res.recordingUrl || res.url || res.interview?.recordingUrl;
      setSavedRecordingUrl(url);
      setSavedProvider(res.storageProvider || res.provider || 'Cloud Storage');
      addToast('Interview recording uploaded to Cloud Storage!', 'success');
    } catch (err) {
      addToast(err.message || 'Failed to upload WebM recording', 'error');
    } finally {
      setUploadingRecording(false);
    }
  };

  const copyRoomLink = () => {
    navigator.clipboard?.writeText(window.location.href);
    addToast('Interview room link copied! Open in a second window to test P2P signaling.', 'success');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex flex-col gap-6 z-10 relative">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold uppercase tracking-wider mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            Jobify Phase 2 • In-Platform WebRTC Video Room
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <Video className="w-7 h-7 text-brand-500" />
            {roomInfo?.role ? `Interview: ${roomInfo.role}` : `Video Interview Room`}
          </h1>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-1">
            <span className="font-mono font-bold text-slate-700 dark:text-slate-200">Room: {roomId}</span>
            {roomInfo?.candidateName && <span>• Candidate: <strong>{roomInfo.candidateName}</strong></span>}
            {roomInfo?.company && <span>• {roomInfo.company}</span>}
            {roomInfo?.date && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" /> {roomInfo.date} {roomInfo.time || ''}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 ${
              peerConnected
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            {connectionState}
          </span>
          <button
            onClick={copyRoomLink}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 flex items-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy Invite Link
          </button>
          <Link
            to={userRole === 'recruiter' ? '/recruiter-dashboard' : '/candidate-dashboard'}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>

      {loadingRoom && (
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-navy-800 bg-white/70 dark:bg-navy-900/50 text-xs text-slate-500">
          Loading room metadata...
        </div>
      )}

      {roomError && (
        <div className="p-4 rounded-2xl border border-amber-300 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>
            Room lookup notice ({roomError}). You can still test local camera/mic, WebRTC signaling, and WebM recording in Solo Preview Mode.
          </span>
        </div>
      )}

      {mediaFallbackNote && (
        <div className="p-3.5 rounded-2xl border border-sky-200 dark:border-sky-900/50 bg-sky-50/50 dark:bg-sky-950/20 text-xs text-sky-700 dark:text-sky-300 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 flex-shrink-0" />
          <span>{mediaFallbackNote}</span>
        </div>
      )}

      {/* Video Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Local Participant / Screen Share Feed */}
        <div className="relative rounded-3xl overflow-hidden border border-slate-200/80 dark:border-navy-800 bg-slate-950 aspect-video shadow-xl">
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className="w-full h-full object-cover"
          />
          <div className="absolute top-4 left-4 flex items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-black/60 backdrop-blur-md text-white text-xs font-bold">
              {currentUser?.name || 'You'} {screenSharing ? '(Screen Share)' : '(Local)'}
            </span>
            {isRecording && (
              <span className="px-3 py-1 rounded-full bg-rose-600 text-white text-xs font-bold flex items-center gap-1.5 animate-pulse">
                <Circle className="w-2.5 h-2.5 fill-current" />
                REC {formatDuration(recordingSeconds)}
              </span>
            )}
          </div>
          {!camEnabled && !screenSharing && (
            <div className="absolute inset-0 bg-slate-900/90 flex flex-col items-center justify-center text-slate-300 gap-2">
              <VideoOff className="w-10 h-10 text-slate-500" />
              <span className="text-xs font-bold">Camera Muted</span>
            </div>
          )}
        </div>

        {/* Remote Peer / Solo Preview Panel */}
        <div className="relative rounded-3xl overflow-hidden border border-slate-200/80 dark:border-navy-800 bg-slate-950 aspect-video shadow-xl flex items-center justify-center">
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className={`w-full h-full object-cover ${peerConnected ? 'block' : 'hidden'}`}
          />
          {!peerConnected && (
            <div className="p-6 text-center flex flex-col items-center gap-3 max-w-sm">
              <div className="w-14 h-14 rounded-2xl bg-brand-500/15 text-brand-400 flex items-center justify-center">
                <Video className="w-7 h-7" />
              </div>
              <h3 className="text-sm font-extrabold text-white">
                {soloMode ? 'Solo / Single-Device Preview Mode' : 'Waiting for Remote Participant'}
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                {inCall
                  ? 'WebRTC signaling is active on this room. Open the invite link in another tab/browser to connect a remote peer, or record a solo screening clip right now.'
                  : 'Click "Join Interview Room" below to initiate WebRTC signaling, or test camera, screen share, and MediaRecorder WebM capture directly.'}
              </p>
            </div>
          )}
          <div className="absolute top-4 left-4">
            <span className="px-3 py-1 rounded-full bg-black/60 backdrop-blur-md text-white text-xs font-bold">
              {peerConnected ? 'Remote Participant' : 'Remote Stage (Awaiting Peer)'}
            </span>
          </div>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/85 dark:bg-navy-900/70 backdrop-blur-xl rounded-3xl p-4 sm:p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={toggleMic}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border transition-all ${
              micEnabled
                ? 'border-slate-200 dark:border-navy-700 bg-white dark:bg-navy-950 text-slate-800 dark:text-slate-100'
                : 'border-rose-300 bg-rose-500/15 text-rose-600 dark:text-rose-400'
            }`}
          >
            {micEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            {micEnabled ? 'Mute Mic' : 'Unmute Mic'}
          </button>

          <button
            onClick={toggleCamera}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border transition-all ${
              camEnabled
                ? 'border-slate-200 dark:border-navy-700 bg-white dark:bg-navy-950 text-slate-800 dark:text-slate-100'
                : 'border-rose-300 bg-rose-500/15 text-rose-600 dark:text-rose-400'
            }`}
          >
            {camEnabled ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
            {camEnabled ? 'Stop Video' : 'Start Video'}
          </button>

          <button
            onClick={toggleScreenShare}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border transition-all ${
              screenSharing
                ? 'border-indigo-400 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                : 'border-slate-200 dark:border-navy-700 bg-white dark:bg-navy-950 text-slate-800 dark:text-slate-100'
            }`}
          >
            {screenSharing ? <MonitorOff className="w-4 h-4" /> : <MonitorUp className="w-4 h-4" />}
            {screenSharing ? 'Stop Share' : 'Share Screen'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isRecording ? (
            <button
              onClick={startRecording}
              className="px-4 py-2.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-2"
            >
              <Circle className="w-3.5 h-3.5 fill-current" />
              Record Interview
            </button>
          ) : (
            <button
              onClick={stopRecording}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-2"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Stop Recording ({formatDuration(recordingSeconds)})
            </button>
          )}

          {!inCall ? (
            <button
              onClick={handleJoinCall}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-2 shadow-sm"
            >
              <PhoneCall className="w-4 h-4" />
              Join Interview Room
            </button>
          ) : (
            <button
              onClick={handleLeaveCall}
              className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-2 shadow-sm"
            >
              <PhoneOff className="w-4 h-4" />
              End Call
            </button>
          )}
        </div>
      </div>

      {/* Recording Preview & Cloud Upload Card */}
      {(recordedPreviewUrl || savedRecordingUrl) && (
        <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/60 backdrop-blur-xl rounded-3xl p-6 shadow-sm flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-brand-500" />
                Interview Recording Capture (WebM)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Save recorded screening sessions directly to Jobify Cloud Object Storage (R2 / S3 / Local).
              </p>
            </div>

            {recordedBlob && (
              <button
                disabled={uploadingRecording}
                onClick={handleUploadRecording}
                className="px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold flex items-center gap-2 disabled:opacity-50"
              >
                <UploadCloud className="w-4 h-4" />
                {uploadingRecording ? 'Uploading WebM...' : 'Save Recording to Cloud'}
              </button>
            )}
          </div>

          {(recordedPreviewUrl || savedRecordingUrl) && (
            <video
              src={recordedPreviewUrl || playbackUrl || undefined}
              controls
              className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-navy-800 bg-black"
            />
          )}

          {savedRecordingUrl && (
            <div className="p-4 rounded-2xl border border-emerald-300/70 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">
                    Saved in {savedProvider || 'Cloud Object Storage'}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 font-mono break-all">
                    {resolveAssetUrl(savedRecordingUrl)}
                  </p>
                </div>
              </div>
              <PrivateDownload reference={savedRecordingUrl}
                className="px-3.5 py-2 rounded-xl bg-white dark:bg-navy-900 border border-emerald-300 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                Open Clip <ExternalLink className="w-3.5 h-3.5" />
              </PrivateDownload>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default VideoInterviewPage;
