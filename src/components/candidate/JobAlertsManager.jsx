import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell, Plus, Trash2, Send, Mail, MessageSquare, MapPin,
  DollarSign, Briefcase, RefreshCw, Edit3, CheckCircle2, Pause, Play, Sparkles
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { formatSalaryINR } from './candidateUtils';

const INITIAL_FORM = {
  name: '',
  query: '',
  location: '',
  radiusKm: 25,
  salaryMin: '',
  workplaceType: 'All',
  frequency: 'daily',
  channels: { email: true, sms: false }
};

export const JobAlertsManager = () => {
  const { addToast } = useToast();
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [digestLoadingId, setDigestLoadingId] = useState(null);
  const [digestPreview, setDigestPreview] = useState(null);

  const loadAlerts = async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/candidate/alerts');
      setAlerts(Array.isArray(res?.alerts) ? res.alerts : Array.isArray(res) ? res : []);
    } catch {
      setAlerts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    apiRequest('/candidate/alerts')
      .then(res => {
        if (!active) return;
        setAlerts(Array.isArray(res?.alerts) ? res.alerts : Array.isArray(res) ? res : []);
      })
      .catch(() => {
        if (active) setAlerts([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const resetForm = () => {
    setForm(INITIAL_FORM);
    setEditingId(null);
  };

  const handleEdit = (alert) => {
    setEditingId(alert.id);
    setForm({
      name: alert.name || alert.title || '',
      query: alert.query || alert.keywords || '',
      location: alert.location || '',
      radiusKm: Number(alert.radiusKm) || 25,
      salaryMin: alert.salaryMin ?? '',
      workplaceType: alert.workplaceType || 'All',
      frequency: alert.frequency || 'daily',
      channels: {
        email: alert.channels?.email !== undefined ? Boolean(alert.channels.email) : true,
        sms: Boolean(alert.channels?.sms)
      }
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() && !form.query.trim()) {
      addToast('Please enter a saved search title or keywords.', 'error');
      return;
    }
    if (!form.channels.email && !form.channels.sms) {
      addToast('Select at least one notification channel (Email or SMS).', 'error');
      return;
    }

    setSubmitting(true);
    const payload = {
      name: form.name.trim() || `${form.query.trim()} Alert`,
      query: form.query.trim(),
      location: form.location.trim(),
      radiusKm: Number(form.radiusKm) || 25,
      salaryMin: form.salaryMin === '' ? 0 : Number(form.salaryMin) || 0,
      workplaceType: form.workplaceType,
      frequency: form.frequency,
      channels: {
        email: Boolean(form.channels.email),
        sms: Boolean(form.channels.sms)
      }
    };

    try {
      if (editingId) {
        const res = await apiRequest(`/candidate/alerts/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload)
        });
        const updated = res?.alert || { ...payload, id: editingId };
        setAlerts(prev => prev.map(a => (a.id === editingId ? updated : a)));
        addToast('Job alert updated!', 'success');
      } else {
        const res = await apiRequest('/candidate/alerts', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        const created = res?.alert || { ...payload, id: `alert-${Date.now()}`, isActive: true };
        setAlerts(prev => [created, ...prev]);
        addToast('Automated job alert created!', 'success');
      }
      resetForm();
    } catch (err) {
      addToast(err.message || 'Could not save job alert.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (alert) => {
    const nextActive = alert.isActive === false ? true : false;
    try {
      const res = await apiRequest(`/candidate/alerts/${alert.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextActive })
      });
      const updated = res?.alert || { ...alert, isActive: nextActive };
      setAlerts(prev => prev.map(a => (a.id === alert.id ? updated : a)));
      addToast(nextActive ? 'Alert resumed.' : 'Alert paused.', 'info');
    } catch (err) {
      addToast(err.message || 'Failed to update alert status.', 'error');
    }
  };

  const handleDelete = async (id) => {
    try {
      await apiRequest(`/candidate/alerts/${id}`, { method: 'DELETE' });
      setAlerts(prev => prev.filter(a => a.id !== id));
      if (editingId === id) resetForm();
      if (digestPreview?.alertId === id) setDigestPreview(null);
      addToast('Job alert deleted.', 'info');
    } catch (err) {
      addToast(err.message || 'Failed to delete alert.', 'error');
    }
  };

  const handleSendDigestNow = async (alert) => {
    setDigestLoadingId(alert.id);
    try {
      const res = await apiRequest(`/candidate/alerts/${alert.id}/digest`, {
        method: 'POST'
      });
      const matchedJobs = res?.matchedJobs || res?.matches || res?.jobs || [];
      setDigestPreview({
        alertId: alert.id,
        alertName: alert.name || alert.title || 'Saved Alert',
        matchedJobs,
        channels: res?.channels || alert.channels,
        sentAt: res?.sentAt || new Date().toISOString(),
        message: res?.message || `Matched ${matchedJobs.length} open role(s) and queued digest.`
      });
      addToast(
        matchedJobs.length > 0
          ? `Digest generated with ${matchedJobs.length} matching job(s)!`
          : 'Digest run completed — 0 new matches right now.',
        'success'
      );
    } catch (err) {
      addToast(err.message || 'Failed to run digest.', 'error');
    } finally {
      setDigestLoadingId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start text-left">
      {/* Create / Edit Alert Form */}
      <div className="lg:col-span-5 border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 shadow-sm flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className="w-4 h-4 text-brand-500" />
              {editingId ? 'Edit Job Alert' : 'Create Automated Job Alert'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Receive daily or weekly digests via Resend Email & Twilio SMS.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white"
            >
              Cancel
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-[10px] uppercase font-bold text-slate-400">Saved Search Title</label>
            <input
              type="text"
              placeholder="e.g. Senior React Roles in Pune"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[10px] uppercase font-bold text-slate-400">Keywords / Exact Phrase</label>
            <input
              type="text"
              placeholder='e.g. "React" AND TypeScript'
              value={form.query}
              onChange={(e) => setForm({ ...form, query: e.target.value })}
              className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-400">Location</label>
              <input
                type="text"
                placeholder="e.g. Bengaluru, Delhi"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-400">Radius</label>
              <select
                value={form.radiusKm}
                onChange={(e) => setForm({ ...form, radiusKm: Number(e.target.value) })}
                className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100"
              >
                {[10, 25, 50, 100].map(km => (
                  <option key={km} value={km}>{km} km</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-400">Min Annual Salary (₹)</label>
              <input
                type="number"
                placeholder="e.g. 1000000"
                value={form.salaryMin}
                onChange={(e) => setForm({ ...form, salaryMin: e.target.value })}
                className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-slate-400">Work Mode</label>
              <select
                value={form.workplaceType}
                onChange={(e) => setForm({ ...form, workplaceType: e.target.value })}
                className="p-2.5 glass-input text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="All">Any Mode</option>
                <option value="Remote">Remote</option>
                <option value="Hybrid">Hybrid</option>
                <option value="Onsite">On-site</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] uppercase font-bold text-slate-400">Digest Frequency</label>
            <div className="grid grid-cols-2 gap-2">
              {['daily', 'weekly'].map(freq => (
                <button
                  key={freq}
                  type="button"
                  onClick={() => setForm({ ...form, frequency: freq })}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold capitalize transition-all ${
                    form.frequency === freq
                      ? 'bg-brand-600 text-white border-brand-600'
                      : 'bg-slate-50 dark:bg-navy-950/40 border-slate-200 dark:border-navy-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {freq} Digest
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-[10px] uppercase font-bold text-slate-400">Delivery Channels</label>
            <div className="flex flex-col gap-2">
              <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-navy-800 bg-slate-50/50 dark:bg-navy-950/40 cursor-pointer">
                <span className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <Mail className="w-4 h-4 text-brand-500" />
                  Email Digest (Resend)
                </span>
                <input
                  type="checkbox"
                  checked={form.channels.email}
                  onChange={(e) => setForm({ ...form, channels: { ...form.channels, email: e.target.checked } })}
                  className="accent-brand-600 w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-navy-800 bg-slate-50/50 dark:bg-navy-950/40 cursor-pointer">
                <span className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <MessageSquare className="w-4 h-4 text-emerald-500" />
                  SMS Alerts (Twilio)
                </span>
                <input
                  type="checkbox"
                  checked={form.channels.sms}
                  onChange={(e) => setForm({ ...form, channels: { ...form.channels, sms: e.target.checked } })}
                  className="accent-brand-600 w-4 h-4"
                />
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-md shadow-brand-500/20 flex items-center justify-center gap-1.5 disabled:opacity-60"
          >
            {submitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {editingId ? 'Save Alert Changes' : 'Create Job Alert'}
          </button>
        </form>
      </div>

      {/* Saved Alerts & Digest Preview */}
      <div className="lg:col-span-7 flex flex-col gap-6">
        <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 shadow-sm flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Saved Job Alerts ({alerts.length})
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Test instant job matching with "Send Digest Now" or manage delivery frequency.
              </p>
            </div>
            <button
              type="button"
              onClick={loadAlerts}
              className="p-2 rounded-xl border border-slate-200 dark:border-navy-800 hover:bg-slate-50 dark:hover:bg-navy-800 text-slate-500"
              title="Refresh alerts"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {loading ? (
            <div className="py-10 text-center text-xs text-slate-500">Loading saved job alerts...</div>
          ) : alerts.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-200 dark:border-navy-800 rounded-2xl flex flex-col items-center gap-2">
              <Bell className="w-8 h-8 text-slate-400" />
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">No automated job alerts yet</p>
              <p className="text-[11px] text-slate-500 max-w-xs">
                Save your ideal role criteria on the left to get real-time Email and SMS notifications from Jobify.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {alerts.map(alert => {
                const isActive = alert.isActive !== false;
                return (
                  <div
                    key={alert.id}
                    className={`p-4 rounded-2xl border transition-all flex flex-col gap-3 ${
                      isActive
                        ? 'border-slate-200 dark:border-navy-800 bg-slate-50/50 dark:bg-navy-950/30'
                        : 'border-slate-200/50 dark:border-navy-800/40 bg-slate-100/40 dark:bg-navy-950/20 opacity-75'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h5 className="text-sm font-bold text-slate-900 dark:text-white">
                            {alert.name || alert.title || 'Saved Search'}
                          </h5>
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-400">
                            {alert.frequency || 'daily'}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              isActive
                                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                : 'bg-slate-200 dark:bg-navy-800 text-slate-500'
                            }`}
                          >
                            {isActive ? 'Active' : 'Paused'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {alert.query && (
                            <span className="flex items-center gap-1">
                              <Sparkles className="w-3 h-3 text-brand-500" /> {alert.query}
                            </span>
                          )}
                          {alert.location && (
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3 h-3" /> {alert.location} ({alert.radiusKm || 25} km)
                            </span>
                          )}
                          {Number(alert.salaryMin) > 0 && (
                            <span className="flex items-center gap-1">
                              <DollarSign className="w-3 h-3" /> {formatSalaryINR(alert.salaryMin)}+
                            </span>
                          )}
                          {alert.workplaceType && alert.workplaceType !== 'All' && (
                            <span className="flex items-center gap-1">
                              <Briefcase className="w-3 h-3" /> {alert.workplaceType}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSendDigestNow(alert)}
                          disabled={digestLoadingId === alert.id}
                          className="px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-60"
                        >
                          {digestLoadingId === alert.id ? (
                            <RefreshCw className="w-3 h-3 animate-spin" />
                          ) : (
                            <Send className="w-3 h-3" />
                          )}
                          Send Digest Now
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(alert)}
                          className="p-2 rounded-xl border border-slate-200 dark:border-navy-800 hover:bg-white dark:hover:bg-navy-900 text-slate-500"
                          title={isActive ? 'Pause alert' : 'Resume alert'}
                        >
                          {isActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEdit(alert)}
                          className="p-2 rounded-xl border border-slate-200 dark:border-navy-800 hover:bg-white dark:hover:bg-navy-900 text-slate-500"
                          title="Edit alert"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(alert.id)}
                          className="p-2 rounded-xl border border-rose-500/20 hover:bg-rose-500/10 text-rose-500"
                          title="Delete alert"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/60 dark:border-navy-800/60 text-[10px] font-bold">
                      <span className="text-slate-400 uppercase">Channels:</span>
                      {alert.channels?.email !== false && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
                          <Mail className="w-3 h-3" /> Resend Email
                        </span>
                      )}
                      {alert.channels?.sms && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                          <MessageSquare className="w-3 h-3" /> Twilio SMS
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Digest Preview Card */}
        {digestPreview && (
          <div className="border border-brand-500/30 bg-brand-500/5 rounded-3xl p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  Live Digest Preview — {digestPreview.alertName}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{digestPreview.message}</p>
              </div>
              <button
                type="button"
                onClick={() => setDigestPreview(null)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white"
              >
                Dismiss
              </button>
            </div>

            {digestPreview.matchedJobs.length > 0 ? (
              <div className="flex flex-col gap-2.5">
                {digestPreview.matchedJobs.map(job => (
                  <Link
                    key={job.id}
                    to={`/jobs/${job.id}`}
                    className="p-3.5 rounded-2xl bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 hover:border-brand-500/50 flex items-center justify-between gap-3 transition-all"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{job.title}</p>
                      <p className="text-[11px] text-slate-500">
                        {job.company} • {job.location}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-brand-600 dark:text-brand-400 flex-shrink-0">
                      {job.salary || (job.salaryMin ? formatSalaryINR(job.salaryMin) : 'View Role')}
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                No active jobs currently matched this exact filter. Try widening the radius or clearing keywords.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
