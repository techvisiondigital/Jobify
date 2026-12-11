import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ThumbsUp,
  MessageSquare,
  Share2,
  Send,
  Sparkles,
  Plus,
  Flame,
  Award,
  CheckCircle2,
  Tag
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useToast } from '../context/ToastContext';

const rebrandText = (text = '') =>
  String(text)
    .replace(/JobSphere AI/gi, 'Jobify AI')
    .replace(/JobSphere/gi, 'Jobify')
    .replace(/SphereHack/gi, 'JobifyHack')
    .replace(/SphereAI/gi, 'Jobify AI')
    .replace(/HireSphere/gi, 'Jobify');

const TRENDING_CHANNELS = [
  '#JobifyAI',
  '#HealthcareDelhi',
  '#JavaReactPune',
  '#VerifiedSkills',
  '#React19',
  '#EarlyPartner'
];

export const FeedPage = () => {
  const { feedPosts, currentUser, addPost, likePost, addCommentToPost } = useAppState();
  const { addToast } = useToast();

  const [postText, setPostText] = useState('');
  const [selectedTag, setSelectedTag] = useState(null);
  const [commentInputs, setCommentInputs] = useState({});
  const [showComments, setShowComments] = useState({});

  const handlePostSubmit = (e) => {
    e.preventDefault();
    if (!postText.trim()) return;

    addPost(postText.trim());
    setPostText('');
    addToast('Post published to Jobify Feed!', 'success');
  };

  const handleLike = (postId) => {
    likePost(postId);
  };

  const handleCommentSubmit = (e, postId) => {
    e.preventDefault();
    const text = commentInputs[postId];
    if (!text || !text.trim()) return;

    addCommentToPost(postId, text.trim());
    setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
    addToast('Comment published!', 'success');
  };

  const toggleComments = (postId) => {
    setShowComments((prev) => ({ ...prev, [postId]: !prev[postId] }));
  };

  const insertChannelTag = (tag) => {
    setSelectedTag((prev) => (prev === tag ? null : tag));
  };

  const filteredPosts = selectedTag
    ? feedPosts.filter((p) => {
        const hay = `${p.content || ''} ${p.author?.title || ''} ${(p.tags || []).join(' ')}`.toLowerCase();
        return hay.includes(selectedTag.replace('#', '').toLowerCase());
      })
    : feedPosts;

  const suggestedConnections = [
    {
      name: 'Alisha Sharma',
      role: 'Design Lead at Linear',
      niche: 'Design Systems',
      avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150'
    },
    {
      name: 'Robert Kowalski',
      role: 'Principal Engineer at Google',
      niche: 'Cloud & Search',
      avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=150'
    },
    {
      name: 'Dr. Ananya Rao',
      role: 'Clinical Ops Lead • Delhi NCR',
      niche: 'Healthcare Delhi',
      avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150'
    }
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex flex-col lg:flex-row gap-8">
      {/* Left Sidebar Mini-Profile */}
      <aside className="w-full lg:w-64 flex flex-col gap-6 flex-shrink-0">
        <div className="border border-slate-200/70 dark:border-navy-800/50 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-5 shadow-sm flex flex-col items-center text-center">
          <img
            src={currentUser.avatar}
            alt={currentUser.name}
            className="w-14 h-14 rounded-full object-cover border border-slate-200 dark:border-navy-800 mb-3 shadow-md"
          />
          <h3 className="text-xs font-bold text-slate-900 dark:text-white leading-tight">{currentUser.name}</h3>
          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 max-w-[180px] leading-snug">
            {rebrandText(currentUser.title)}
          </p>

          <div className="h-px bg-slate-100 dark:bg-navy-800 w-full my-4" />

          <div className="flex flex-col gap-2 w-full text-left">
            <div className="flex justify-between text-[10px] font-semibold text-slate-500 dark:text-slate-400">
              <span>Profile Views:</span>
              <span className="text-slate-800 dark:text-slate-200 font-extrabold">240</span>
            </div>
            <div className="flex justify-between text-[10px] font-semibold text-slate-500 dark:text-slate-400">
              <span>Post Impressions:</span>
              <span className="text-slate-800 dark:text-slate-200 font-extrabold">1,450</span>
            </div>
          </div>

          <Link
            to="/skill-tests"
            className="mt-4 w-full py-2 px-3 rounded-xl bg-brand-500/10 hover:bg-brand-500/20 text-brand-600 dark:text-brand-400 text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Award className="w-3.5 h-3.5" />
            Earn Verified Badges
          </Link>
        </div>

        {/* Micro-Niche & Trending Channels */}
        <div className="border border-slate-200/60 dark:border-navy-800/50 bg-white/70 dark:bg-navy-900/40 rounded-3xl p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h4 className="text-[10px] uppercase font-bold text-slate-400 tracking-wider flex items-center gap-1">
              <Tag className="w-3 h-3" /> Micro-Niche Channels
            </h4>
            {selectedTag && (
              <button
                onClick={() => setSelectedTag(null)}
                className="text-[10px] font-bold text-rose-500 hover:underline"
              >
                Clear
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TRENDING_CHANNELS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => insertChannelTag(tag)}
                className={`text-[10px] font-semibold px-2 py-1 rounded-lg transition-colors ${
                  selectedTag === tag
                    ? 'bg-brand-600 text-white'
                    : 'bg-brand-500/10 text-brand-600 dark:text-brand-400 hover:bg-brand-500/20'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Middle Feed Stream */}
      <div className="flex-grow flex flex-col gap-6 max-w-2xl w-full">
        {/* Create Post Card */}
        <div className="border border-slate-200/70 dark:border-navy-800/50 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-4 shadow-sm flex gap-3">
          <img
            src={currentUser.avatar}
            alt={currentUser.name}
            className="w-10 h-10 rounded-full object-cover flex-shrink-0 border border-slate-200/50 dark:border-navy-800"
          />
          <form onSubmit={handlePostSubmit} className="flex-1 flex flex-col gap-3">
            <textarea
              placeholder="Share career milestones, micro-niche hiring updates, or project launches on Jobify..."
              value={postText}
              onChange={(e) => setPostText(e.target.value)}
              rows="3"
              className="w-full bg-slate-50/70 dark:bg-navy-950/50 border border-slate-200 dark:border-navy-800 rounded-2xl p-3 text-xs text-slate-800 dark:text-slate-200 outline-none resize-none focus:border-brand-500"
              required
            />
            <div className="flex justify-between items-center border-t border-slate-100 dark:border-navy-800 pt-2 flex-wrap gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] text-slate-400 font-semibold flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-brand-500" />
                  Jobify AI posting formats
                </span>
                <button
                  type="button"
                  onClick={() => setPostText((t) => `${t}${t ? ' ' : ''}#HealthcareDelhi `)}
                  className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                >
                  + #HealthcareDelhi
                </button>
                <button
                  type="button"
                  onClick={() => setPostText((t) => `${t}${t ? ' ' : ''}#PartnerLaunch `)}
                  className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
                >
                  + #PartnerLaunch
                </button>
              </div>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-md shadow-brand-500/10 transition-colors flex items-center gap-1"
              >
                Publish Post
              </button>
            </div>
          </form>
        </div>

        {/* Posts Stream */}
        <div className="flex flex-col gap-4">
          <AnimatePresence>
            {filteredPosts.map((post) => {
              const showCommentBox = showComments[post.id];
              const commentInput = commentInputs[post.id] || '';
              const comments = post.comments || [];

              return (
                <motion.div
                  key={post.id}
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="border border-slate-200/70 dark:border-navy-800/50 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-5 shadow-sm flex flex-col gap-4 relative"
                >
                  {/* Post Author Header */}
                  <div className="flex justify-between items-start gap-4">
                    <div className="flex items-center gap-3">
                      <img
                        src={post.author?.avatar}
                        alt={post.author?.name}
                        className="w-10 h-10 rounded-full object-cover border border-slate-200/50 dark:border-navy-800"
                      />
                      <div>
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                          {post.author?.name}
                          {post.author?.isVerified && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-brand-500" />
                          )}
                          {post.nicheTag && (
                            <span className="text-[9.5px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                              {post.nicheTag}
                            </span>
                          )}
                        </h4>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          {rebrandText(post.author?.title)}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] text-slate-400 font-medium">{post.time}</span>
                  </div>

                  {/* Post Content */}
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {rebrandText(post.content)}
                  </p>

                  <div className="h-px bg-slate-100 dark:bg-navy-800 w-full" />

                  {/* Interaction Buttons */}
                  <div className="flex items-center gap-6 text-slate-400 text-xs font-bold select-none">
                    <button
                      onClick={() => handleLike(post.id)}
                      className={`flex items-center gap-1.5 hover:text-brand-500 transition-colors ${
                        post.userHasLiked ? 'text-brand-500' : ''
                      }`}
                    >
                      <ThumbsUp className={`w-4 h-4 ${post.userHasLiked ? 'fill-current' : ''}`} />
                      <span>{post.likesCount ?? post.likes ?? 0}</span>
                    </button>

                    <button
                      onClick={() => toggleComments(post.id)}
                      className={`flex items-center gap-1.5 hover:text-brand-500 transition-colors ${
                        showCommentBox ? 'text-brand-500 font-semibold' : ''
                      }`}
                    >
                      <MessageSquare className="w-4 h-4" />
                      <span>{comments.length}</span>
                    </button>

                    <button
                      onClick={() => addToast('Jobify post link copied!', 'success')}
                      className="flex items-center gap-1.5 hover:text-brand-500 transition-colors ml-auto"
                    >
                      <Share2 className="w-4 h-4" />
                      <span className="hidden sm:inline">Share</span>
                    </button>
                  </div>

                  {/* Comments Drawer */}
                  {showCommentBox && (
                    <div className="border-t border-slate-100 dark:border-navy-800 pt-4 flex flex-col gap-3">
                      <div className="flex flex-col gap-2.5 max-h-40 overflow-y-auto no-scrollbar">
                        {comments.length > 0 ? (
                          comments.map((c) => (
                            <div
                              key={c.id}
                              className="p-3 rounded-2xl bg-slate-50/70 dark:bg-navy-950/50 border border-slate-200/40 dark:border-navy-800 text-[11px] leading-relaxed flex gap-2"
                            >
                              <span className="font-extrabold text-slate-800 dark:text-white flex-shrink-0">
                                {c.author}:
                              </span>
                              <span className="text-slate-600 dark:text-slate-300">{rebrandText(c.text)}</span>
                            </div>
                          ))
                        ) : (
                          <p className="text-[10px] text-slate-400 italic text-center py-2">
                            No comments yet. Write the first!
                          </p>
                        )}
                      </div>

                      <form
                        onSubmit={(e) => handleCommentSubmit(e, post.id)}
                        className="flex gap-2 bg-slate-50/70 dark:bg-navy-950/50 p-2 border border-slate-200 dark:border-navy-800 rounded-xl"
                      >
                        <input
                          type="text"
                          placeholder="Write a comment..."
                          value={commentInput}
                          onChange={(e) =>
                            setCommentInputs((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                          className="flex-grow bg-transparent text-[11px] px-2 outline-none text-slate-800 dark:text-slate-200 placeholder-slate-400"
                          required
                        />
                        <button
                          type="submit"
                          className="p-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white transition-colors"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>

          {filteredPosts.length === 0 && (
            <div className="p-10 text-center rounded-3xl border border-dashed border-slate-200 dark:border-navy-800 text-xs text-slate-500">
              No feed posts matched {selectedTag}. Clear the channel filter or publish the first post!
            </div>
          )}
        </div>
      </div>

      {/* Right Sidebar */}
      <aside className="w-full lg:w-80 flex flex-col gap-6 flex-shrink-0">
        {/* Trending Industry & Launch Strategy Updates */}
        <div className="border border-slate-200/70 dark:border-navy-800/50 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-5 shadow-sm flex flex-col gap-4">
          <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-rose-500" />
            Jobify Market & Niche Signals
          </h4>
          <div className="flex flex-col gap-3">
            {[
              {
                title: 'Healthcare Roles Launch Cohort in Delhi NCR',
                desc: 'Micro-niche verified hospital & healthtech hiring sprint',
                hot: true
              },
              {
                title: 'Early Partner 6–12 Mo Free Premium Access',
                desc: 'Partner employers publishing exclusive Jobify roles',
                hot: false
              },
              {
                title: 'Verified Skill Badges Boost Shortlists',
                desc: 'Timed Coding, Language & Cognitive tests live in Phase 2',
                hot: false
              }
            ].map((news, i) => (
              <div key={i} className="flex flex-col gap-0.5 group cursor-pointer hover:underline">
                <h5 className="text-[11.5px] font-bold text-slate-800 dark:text-slate-200 leading-snug truncate">
                  {news.hot && <span className="text-rose-500 mr-1">●</span>}
                  {news.title}
                </h5>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{news.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Suggested Connections */}
        <div className="border border-slate-200/70 dark:border-navy-800/50 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-5 shadow-sm flex flex-col gap-4">
          <h4 className="text-sm font-bold text-slate-900 dark:text-white">People you may know</h4>
          <div className="flex flex-col gap-3.5">
            {suggestedConnections.map((user, i) => (
              <div key={i} className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <img src={user.avatar} alt={user.name} className="w-8 h-8 rounded-full object-cover" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-slate-900 dark:text-white truncate">{user.name}</p>
                    <p className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate leading-none mt-0.5">
                      {user.role}
                    </p>
                    <span className="text-[9px] font-semibold text-brand-600 dark:text-brand-400">{user.niche}</span>
                  </div>
                </div>

                <button
                  onClick={() => addToast(`Connection request sent to ${user.name}!`, 'success')}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-navy-800 hover:bg-slate-100 dark:hover:bg-navy-800 text-slate-500 hover:text-brand-500 dark:text-slate-300 dark:hover:text-white transition-all flex items-center justify-center flex-shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
};
