import React, { useEffect, useState } from 'react';
import { ThumbsUp, MessageSquare, Plus, Trophy, Send, X } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type { CommunityGroup, CommunityPost, UserProfile } from '../types.ts';

interface CommunityViewProps {
  user: UserProfile;
}

export const CommunityView: React.FC<CommunityViewProps> = ({ user }) => {
  const [communities, setCommunities] = useState<CommunityGroup[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);

  // Create community modal
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupCat, setGroupCat] = useState('Programming');
  const [groupScope, setGroupScope] = useState<'inter-college' | 'college'>('college');
  const [groupDesc, setGroupDesc] = useState('');

  // Create post
  const [postType, setPostType] = useState<'discussion' | 'achievement' | 'collaboration'>('discussion');
  const [postTitle, setPostTitle] = useState('');
  const [postBody, setPostBody] = useState('');

  // Comment drafts
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  const loadCommunities = async () => {
    const res = await apiRequest<{ communities: CommunityGroup[] }>('/communities');
    setCommunities(res.communities);
    if (!activeId && res.communities.length > 0) {
      setActiveId(res.communities[0].id);
    }
    setLoading(false);
  };

  const loadPosts = async (commId: string) => {
    if (!commId) return;
    const res = await apiRequest<{ posts: CommunityPost[] }>(`/communities/${commId}/posts`);
    setPosts(res.posts);
  };

  useEffect(() => {
    loadCommunities();
  }, []);

  useEffect(() => {
    if (activeId) loadPosts(activeId);
  }, [activeId]);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest<{ community: CommunityGroup }>('/communities', {
        method: 'POST',
        body: JSON.stringify({
          name: groupName,
          category: groupCat,
          scope: groupScope,
          description: groupDesc,
        }),
      });
      setShowNewGroup(false);
      setGroupName('');
      setGroupDesc('');
      await loadCommunities();
      setActiveId(res.community.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create community.');
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId) return;
    setError('');
    try {
      await apiRequest(`/communities/${activeId}/posts`, {
        method: 'POST',
        body: JSON.stringify({ postType, title: postTitle, body: postBody }),
      });
      setPostTitle('');
      setPostBody('');
      loadPosts(activeId);
      loadCommunities();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish post.');
    }
  };

  const handleUpvote = async (postId: string) => {
    await apiRequest(`/posts/${postId}/upvote`, { method: 'POST' });
    loadPosts(activeId);
  };

  const handleComment = async (postId: string) => {
    const text = (commentDrafts[postId] || '').trim();
    if (!text) return;
    await apiRequest(`/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body: text }),
    });
    setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
    loadPosts(activeId);
  };

  const activeGroup = communities.find((c) => c.id === activeId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Inter-College Community
          </h1>
          <p className="text-sm text-slate-600">
            Cross-college &amp; campus groups for coding, hackathons, project collaboration, and student achievements.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewGroup(true)}
          className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap"
        >
          <Plus className="w-4 h-4" /> New Community Group
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar groups */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <h2 className="font-display text-sm font-bold text-slate-900 px-2 pb-1">
            Discussion &amp; Campus Groups
          </h2>
          {loading ? (
            <div className="h-32 animate-pulse bg-slate-100 rounded-lg" />
          ) : (
            communities.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveId(c.id)}
                className={`w-full text-left p-3 rounded-lg transition-colors ${
                  c.id === activeId ? 'bg-blue-50 border border-blue-200' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 truncate">{c.name}</span>
                  <span className="text-xs text-slate-500 tabular-nums shrink-0">{c.post_count}</span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {c.category} · {c.scope === 'college' ? c.college_name || user.collegeName || 'Campus' : 'Inter-College'}
                </p>
              </button>
            ))
          )}
        </aside>

        {/* Feed */}
        <div className="lg:col-span-8 space-y-5">
          {activeGroup && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">
                {activeGroup.category} ·{' '}
                {activeGroup.scope === 'college'
                  ? activeGroup.college_name || 'College Group'
                  : 'Open Across All Colleges'}
              </p>
              <h2 className="font-display text-xl font-bold text-slate-900 mt-1">{activeGroup.name}</h2>
              <p className="text-sm text-slate-600 mt-1">{activeGroup.description}</p>
            </div>
          )}

          {/* New Post Box */}
          <form
            onSubmit={handleCreatePost}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-900">Start a thread or share a win</span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    ['discussion', 'Discussion'],
                    ['collaboration', 'Project Collab'],
                    ['achievement', 'Achievement'],
                  ] as const
                ).map(([type, label]) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setPostType(type)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md whitespace-nowrap ${
                      postType === type ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <input
              type="text"
              required
              minLength={4}
              value={postTitle}
              onChange={(e) => setPostTitle(e.target.value)}
              placeholder={
                postType === 'achievement'
                  ? 'Share your milestone (e.g. Won 2nd place at Smart India Hackathon!)'
                  : 'Post headline...'
              }
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
            <textarea
              required
              minLength={6}
              rows={3}
              value={postBody}
              onChange={(e) => setPostBody(e.target.value)}
              placeholder="Write your thoughts, project pitch, or story..."
              className="w-full p-3 rounded-lg border border-slate-300 text-sm"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
              >
                Publish Post
              </button>
            </div>
          </form>

          {/* Posts */}
          {posts.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              No posts in this community yet. Start the conversation above!
            </div>
          ) : (
            posts.map((p) => (
              <article key={p.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 flex items-center gap-1.5">
                      {p.post_type === 'achievement' && (
                        <Trophy className="w-3.5 h-3.5 text-amber-600" />
                      )}
                      <span className="capitalize font-medium text-slate-700">{p.post_type}</span>
                      <span>·</span>
                      <span>{p.author_name}</span>
                      {p.author_college && <span>· {p.author_college}</span>}
                    </p>
                    <h3 className="font-display text-lg font-bold text-slate-900 mt-1">{p.title}</h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleUpvote(p.id)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 tabular-nums shrink-0 ${
                      p.upvoted
                        ? 'bg-blue-50 border-blue-200 text-blue-700'
                        : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    {p.upvotes}
                  </button>
                </div>

                <p className="text-sm text-slate-700 whitespace-pre-wrap">{p.body}</p>

                {/* Comments */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <p className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                    <MessageSquare className="w-3.5 h-3.5" /> {p.comments.length} Comments
                  </p>
                  {p.comments.map((cm) => (
                    <div key={cm.id} className="p-2.5 rounded-lg bg-slate-50 text-xs">
                      <span className="font-semibold text-slate-900">{cm.author_name}</span>
                      {cm.author_college && (
                        <span className="text-slate-500"> · {cm.author_college}</span>
                      )}
                      <p className="text-slate-700 mt-1">{cm.body}</p>
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={commentDrafts[p.id] || ''}
                      onChange={(e) =>
                        setCommentDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                      }
                      placeholder="Add a comment..."
                      className="flex-1 h-9 px-3 rounded-lg border border-slate-300 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleComment(p.id)}
                      className="h-9 px-3 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1"
                    >
                      <Send className="w-3 h-3" /> Reply
                    </button>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      </div>

      {/* NEW COMMUNITY MODAL */}
      {showNewGroup && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateGroup}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">Create Community Group</h2>
              <button
                type="button"
                onClick={() => setShowNewGroup(false)}
                className="p-1 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              required
              minLength={3}
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Group name (e.g. ECE VLSI Study Circle)"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={groupCat}
                onChange={(e) => setGroupCat(e.target.value)}
                className="h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
              >
                {['Programming', 'Hackathons', 'Project Collaboration', 'Cultural', 'College', 'Achievements'].map(
                  (c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  )
                )}
              </select>
              <select
                value={groupScope}
                onChange={(e) => setGroupScope(e.target.value as 'inter-college' | 'college')}
                className="h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="college">My College Only</option>
                <option value="inter-college">Inter-College</option>
              </select>
            </div>
            <textarea
              required
              rows={3}
              value={groupDesc}
              onChange={(e) => setGroupDesc(e.target.value)}
              placeholder="What is this group about?"
              className="w-full p-3 rounded-lg border border-slate-300 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewGroup(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold"
              >
                Create Group
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
