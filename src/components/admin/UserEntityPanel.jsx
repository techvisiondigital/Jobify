import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Building2,
  ShieldCheck,
  ShieldX,
  Users,
  Ban,
  CheckCircle2,
  Ticket,
  Search,
  RefreshCw,
  Mail,
  Briefcase,
  Globe,
  AlertCircle,
  MessageSquareText
} from 'lucide-react';
import { apiRequest, resolveAssetUrl } from '../../lib/api';
import { useToast } from '../../context/ToastContext';

export const UserEntityPanel = ({
  companies = [],
  verifiedCompanies = [],
  onRefreshOverview
}) => {
  const { addToast } = useToast();

  const [section, setSection] = useState('companies'); // 'companies' | 'users' | 'tickets'
  const [searchQuery, setSearchQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState('all'); // 'all' | 'verified' | 'pending'
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [userStatusFilter, setUserStatusFilter] = useState('all');
  const [ticketFilter, setTicketFilter] = useState('all');

  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState(null);

  const [tickets, setTickets] = useState([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);
  const [ticketsError, setTicketsError] = useState(null);

  const [resolutionNotes, setResolutionNotes] = useState({});
  const [busyId, setBusyId] = useState(null);

  const fetchUsers = useCallback(async () => {
    setUsersLoading(true);
    setUsersError(null);
    try {
      const data = await apiRequest('/admin/users');
      setUsers(Array.isArray(data) ? data : (data.users || []));
    } catch (err) {
      setUsersError(err.message || 'Unable to load user directory');
    } finally {
      setUsersLoading(false);
    }
  }, []);

  const fetchTickets = useCallback(async () => {
    setTicketsLoading(true);
    setTicketsError(null);
    try {
      const data = await apiRequest('/admin/tickets');
      setTickets(Array.isArray(data) ? data : (data.tickets || data.contacts || []));
    } catch (err) {
      setTicketsError(err.message || 'Unable to load support tickets');
    } finally {
      setTicketsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest('/admin/users')
      .then((data) => {
        if (!active) return;
        setUsers(Array.isArray(data) ? data : (data.users || []));
        setUsersError(null);
      })
      .catch((err) => {
        if (!active) return;
        setUsersError(err.message || 'Unable to load user directory');
      })
      .finally(() => {
        if (active) setUsersLoading(false);
      });

    apiRequest('/admin/tickets')
      .then((data) => {
        if (!active) return;
        setTickets(Array.isArray(data) ? data : (data.tickets || data.contacts || []));
        setTicketsError(null);
      })
      .catch((err) => {
        if (!active) return;
        setTicketsError(err.message || 'Unable to load support tickets');
      })
      .finally(() => {
        if (active) setTicketsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Normalize companies list from overview.companies or fallback to verifiedCompanies strings
  const normalizedCompanies = useMemo(() => {
    if (Array.isArray(companies) && companies.length > 0) {
      return companies.map((c) => {
        if (typeof c === 'string') {
          return {
            id: c,
            name: c,
            isVerified: verifiedCompanies.includes(c),
            industry: 'Technology',
            location: 'Global',
            activeJobsCount: 0,
            activePlan: 'free'
          };
        }
        const verified =
          typeof c.isVerified === 'boolean'
            ? c.isVerified
            : typeof c.verified === 'boolean'
              ? c.verified
              : verifiedCompanies.includes(c.name);
        return {
          ...c,
          id: c.id || c.slug || c.name,
          isVerified: verified
        };
      });
    }
    return verifiedCompanies.map((name) => ({
      id: name,
      name,
      isVerified: true,
      industry: 'Partner Employer',
      location: 'Global',
      activeJobsCount: 0,
      activePlan: 'partner'
    }));
  }, [companies, verifiedCompanies]);

  const filteredCompanies = normalizedCompanies.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (c.name || '').toLowerCase().includes(q) ||
      (c.industry || '').toLowerCase().includes(q) ||
      (c.location || '').toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (companyFilter === 'verified') return c.isVerified;
    if (companyFilter === 'pending') return !c.isVerified;
    return true;
  });

  const filteredUsers = users.filter((u) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (u.name || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.title || '').toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (userRoleFilter !== 'all' && u.role !== userRoleFilter) return false;
    if (userStatusFilter === 'blocked' && !u.isBlocked) return false;
    if (userStatusFilter === 'active' && u.isBlocked) return false;
    return true;
  });

  const filteredTickets = tickets.filter((t) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (t.name || '').toLowerCase().includes(q) ||
      (t.email || '').toLowerCase().includes(q) ||
      (t.company || '').toLowerCase().includes(q) ||
      (t.subject || '').toLowerCase().includes(q) ||
      (t.message || '').toLowerCase().includes(q);
    if (!matchesSearch) return false;
    const statusNorm = (t.status || 'Open').toLowerCase();
    if (ticketFilter === 'open') return statusNorm === 'open' || statusNorm === 'in progress';
    if (ticketFilter === 'resolved') return statusNorm === 'resolved' || statusNorm === 'closed';
    return true;
  });

  const handleVerifyCompany = async (company) => {
    const targetId = company.id || company.name;
    setBusyId(`company-${targetId}`);
    try {
      await apiRequest(`/admin/companies/${encodeURIComponent(targetId)}/verify`, {
        method: 'POST',
        body: JSON.stringify({ verified: !company.isVerified })
      });
      addToast(
        `${company.isVerified ? 'Revoked verification for' : 'Verified corporate account:'} ${company.name}`,
        'success'
      );
      if (onRefreshOverview) await onRefreshOverview();
    } catch (err) {
      addToast(err.message || 'Failed to update company verification', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleBlockUser = async (user) => {
    const nextBlocked = !user.isBlocked;
    setBusyId(`user-${user.id}`);
    try {
      const res = await apiRequest(`/admin/users/${encodeURIComponent(user.id)}/block`, {
        method: 'PATCH',
        body: JSON.stringify({
          isBlocked: nextBlocked,
          reason: nextBlocked ? 'Flagged by Super Admin moderation review' : undefined
        })
      });
      const updatedUser = res.user || { ...user, isBlocked: nextBlocked };
      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, ...updatedUser } : u)));
      addToast(
        `${nextBlocked ? 'Blocked' : 'Unblocked'} account: ${user.name || user.email}`,
        nextBlocked ? 'info' : 'success'
      );
      if (onRefreshOverview) await onRefreshOverview();
    } catch (err) {
      addToast(err.message || 'Failed to update user block status', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateTicket = async (ticket, nextStatus) => {
    setBusyId(`ticket-${ticket.id}`);
    try {
      const note = resolutionNotes[ticket.id] ?? ticket.adminNote ?? ticket.resolutionNote ?? '';
      const res = await apiRequest(`/admin/tickets/${encodeURIComponent(ticket.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          adminNote: note,
          resolutionNote: note
        })
      });
      const updatedTicket = res.ticket || {
        ...ticket,
        status: nextStatus,
        adminNote: note,
        resolutionNote: note
      };
      setTickets((prev) => prev.map((t) => (t.id === ticket.id ? { ...t, ...updatedTicket } : t)));
      addToast(`Ticket marked as ${nextStatus}`, 'success');
    } catch (err) {
      addToast(err.message || 'Failed to update ticket', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openTicketCount = tickets.filter(
    (t) => !['resolved', 'closed'].includes((t.status || 'open').toLowerCase())
  ).length;
  const blockedUserCount = users.filter((u) => u.isBlocked).length;

  return (
    <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 shadow-sm flex flex-col gap-6">
      {/* Header & Section Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-brand-500" />
            User, Corporate & Support Entity Management
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Verify corporate recruiters, block fraudulent user accounts, and resolve inbound support & partner inquiries.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-slate-100/80 dark:bg-navy-950/70 p-1 rounded-2xl border border-slate-200/70 dark:border-navy-800">
          {[
            { id: 'companies', label: `Corporate Accounts (${normalizedCompanies.length})`, icon: Building2 },
            { id: 'users', label: `Users (${users.length}${blockedUserCount ? ` • ${blockedUserCount} blocked` : ''})`, icon: Users },
            { id: 'tickets', label: `Support Tickets (${openTicketCount} open)`, icon: Ticket }
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setSection(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                  section === tab.id
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Search & Contextual Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              section === 'companies'
                ? 'Search company name, industry, location...'
                : section === 'users'
                  ? 'Search user name, email, or title...'
                  : 'Search ticket sender, subject, company...'
            }
            className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-950/60 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-brand-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {section === 'companies' && (
            <select
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value)}
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-950/60 text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Companies</option>
              <option value="verified">Verified Only</option>
              <option value="pending">Pending Verification</option>
            </select>
          )}

          {section === 'users' && (
            <>
              <select
                value={userRoleFilter}
                onChange={(e) => setUserRoleFilter(e.target.value)}
                className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-950/60 text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Roles</option>
                <option value="candidate">Candidates</option>
                <option value="recruiter">Recruiters</option>
                <option value="admin">Admins</option>
              </select>
              <select
                value={userStatusFilter}
                onChange={(e) => setUserStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-950/60 text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="blocked">Blocked</option>
              </select>
            </>
          )}

          {section === 'tickets' && (
            <select
              value={ticketFilter}
              onChange={(e) => setTicketFilter(e.target.value)}
              className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-950/60 text-slate-700 dark:text-slate-200"
            >
              <option value="all">All Tickets</option>
              <option value="open">Open / In Progress</option>
              <option value="resolved">Resolved</option>
            </select>
          )}

          <button
            onClick={() => {
              if (section === 'companies' && onRefreshOverview) onRefreshOverview();
              if (section === 'users') fetchUsers();
              if (section === 'tickets') fetchTickets();
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-navy-800 hover:bg-slate-100 dark:hover:bg-navy-800 text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Section 1: Corporate Account Verification */}
      {section === 'companies' && (
        <div className="overflow-x-auto">
          {filteredCompanies.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-200 dark:border-navy-800 rounded-2xl text-xs text-slate-500 dark:text-slate-400">
              No matching corporate accounts found.
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-slate-200/70 dark:border-navy-800 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  <th className="p-3">Company</th>
                  <th className="p-3">Industry & Location</th>
                  <th className="p-3">Active Plan</th>
                  <th className="p-3 text-center">Jobs</th>
                  <th className="p-3 text-center">Status</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredCompanies.map((company) => {
                  const busy = busyId === `company-${company.id || company.name}`;
                  return (
                    <tr
                      key={company.id || company.name}
                      className="border-b border-slate-100 dark:border-navy-800/60 hover:bg-slate-50/70 dark:hover:bg-navy-950/30 transition-colors"
                    >
                      <td className="p-3">
                        <div className="flex items-center gap-3">
                          {company.logoUrl ? (
                            <img
                              src={resolveAssetUrl(company.logoUrl)}
                              alt={company.name}
                              className="w-9 h-9 rounded-xl object-cover border border-slate-200 dark:border-navy-800"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center font-extrabold text-sm">
                              {(company.name || 'C').charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                              {company.name}
                              {company.isVerified && (
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                              )}
                            </p>
                            {company.website && (
                              <span className="text-[10px] text-slate-400 flex items-center gap-1">
                                <Globe className="w-3 h-3" /> {company.website}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="p-3 text-xs text-slate-600 dark:text-slate-300">
                        <span className="font-semibold">{company.industry || 'General Tech'}</span>
                        <span className="block text-[10px] text-slate-400">{company.location || 'Remote / India'}</span>
                      </td>
                      <td className="p-3">
                        <span className="text-[10px] uppercase font-bold px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                          {company.activePlan || 'Free'}
                        </span>
                      </td>
                      <td className="p-3 text-center text-xs font-bold text-slate-700 dark:text-slate-200">
                        <span className="inline-flex items-center gap-1">
                          <Briefcase className="w-3.5 h-3.5 text-slate-400" />
                          {company.activeJobsCount ?? company.jobsCount ?? 0}
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        <span
                          className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                            company.isVerified
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {company.isVerified ? 'Verified Employer' : 'Pending Review'}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <button
                          disabled={busy}
                          onClick={() => handleVerifyCompany(company)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all inline-flex items-center gap-1.5 disabled:opacity-50 ${
                            company.isVerified
                              ? 'border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
                              : 'border-brand-500 text-brand-600 dark:text-brand-400 hover:bg-brand-500/10'
                          }`}
                        >
                          {company.isVerified ? (
                            <>
                              <ShieldX className="w-3.5 h-3.5" />
                              {busy ? 'Updating...' : 'Revoke'}
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="w-3.5 h-3.5" />
                              {busy ? 'Verifying...' : 'Verify Account'}
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Section 2: Fraudulent User Blocking */}
      {section === 'users' && (
        <div className="overflow-x-auto">
          {usersError ? (
            <div className="p-4 rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/20 text-xs text-rose-600 dark:text-rose-400 flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                {usersError}
              </span>
              <button onClick={fetchUsers} className="font-bold underline">
                Retry
              </button>
            </div>
          ) : usersLoading ? (
            <div className="py-12 text-center text-xs text-slate-400">Loading platform user accounts...</div>
          ) : filteredUsers.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-200 dark:border-navy-800 rounded-2xl text-xs text-slate-500">
              No users match the selected filters.
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-slate-200/70 dark:border-navy-800 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  <th className="p-3">Account</th>
                  <th className="p-3">Role</th>
                  <th className="p-3">Verification</th>
                  <th className="p-3 text-center">Account State</th>
                  <th className="p-3 text-right">Fraud / Safety Control</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((user) => {
                  const busy = busyId === `user-${user.id}`;
                  const isAdmin = user.role === 'admin';
                  return (
                    <tr
                      key={user.id}
                      className="border-b border-slate-100 dark:border-navy-800/60 hover:bg-slate-50/70 dark:hover:bg-navy-950/30 transition-colors"
                    >
                      <td className="p-3">
                        <div className="flex items-center gap-3">
                          <img
                            src={resolveAssetUrl(user.avatar) || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100'}
                            alt={user.name}
                            className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-navy-800"
                          />
                          <div>
                            <p className="text-xs font-bold text-slate-900 dark:text-white">{user.name}</p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400">{user.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="p-3">
                        <span
                          className={`text-[10px] uppercase font-bold px-2.5 py-1 rounded-full ${
                            user.role === 'admin'
                              ? 'bg-purple-500/15 text-purple-600 dark:text-purple-400'
                              : user.role === 'recruiter'
                                ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                                : 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                          }`}
                        >
                          {user.role || 'candidate'}
                        </span>
                      </td>
                      <td className="p-3 text-[11px] text-slate-500 dark:text-slate-400">
                        {user.emailVerified || user.phoneVerified ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> OTP Verified
                          </span>
                        ) : (
                          <span>Standard</span>
                        )}
                      </td>
                      <td className="p-3 text-center">
                        <span
                          className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                            user.isBlocked
                              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                              : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {user.isBlocked ? 'Blocked' : 'Active'}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <button
                          disabled={busy || isAdmin}
                          title={isAdmin ? 'Super Admin accounts cannot be self-blocked here' : undefined}
                          onClick={() => handleToggleBlockUser(user)}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all inline-flex items-center gap-1.5 disabled:opacity-40 ${
                            user.isBlocked
                              ? 'border-emerald-300 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10'
                              : 'border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
                          }`}
                        >
                          <Ban className="w-3.5 h-3.5" />
                          {busy ? 'Updating...' : user.isBlocked ? 'Unblock User' : 'Block Fraudulent'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Section 3: Support Tickets Resolution */}
      {section === 'tickets' && (
        <div className="flex flex-col gap-4">
          {ticketsError ? (
            <div className="p-4 rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/20 text-xs text-rose-600 dark:text-rose-400 flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                {ticketsError}
              </span>
              <button onClick={fetchTickets} className="font-bold underline">
                Retry
              </button>
            </div>
          ) : ticketsLoading ? (
            <div className="py-12 text-center text-xs text-slate-400">Loading inbound support tickets...</div>
          ) : filteredTickets.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-200 dark:border-navy-800 rounded-2xl text-xs text-slate-500">
              No support tickets found matching your filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredTickets.map((ticket) => {
                const busy = busyId === `ticket-${ticket.id}`;
                const status = ticket.status || 'Open';
                const isResolved = ['resolved', 'closed'].includes(status.toLowerCase());
                return (
                  <div
                    key={ticket.id}
                    className="p-4 rounded-2xl border border-slate-200/80 dark:border-navy-800 bg-slate-50/60 dark:bg-navy-950/40 flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">{ticket.name}</span>
                          <span className="text-[9.5px] uppercase font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                            {ticket.type || 'support'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                          <Mail className="w-3 h-3" /> {ticket.email}
                          {ticket.company ? ` • ${ticket.company}` : ''}
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${
                          isResolved
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : status.toLowerCase() === 'in progress'
                              ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                              : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {status}
                      </span>
                    </div>

                    {(ticket.subject || ticket.sourcingNeeds) && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 font-semibold">
                        {ticket.subject ? `Subject: ${ticket.subject}` : ''}
                        {ticket.sourcingNeeds ? ` • Needs: ${ticket.sourcingNeeds}` : ''}
                      </div>
                    )}

                    <p className="text-xs text-slate-700 dark:text-slate-300 bg-white dark:bg-navy-900/60 p-3 rounded-xl border border-slate-200/60 dark:border-navy-800/70 leading-relaxed">
                      {ticket.message}
                    </p>

                    <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center pt-1">
                      <div className="relative flex-1">
                        <MessageSquareText className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          placeholder="Add resolution note..."
                          value={resolutionNotes[ticket.id] ?? ticket.adminNote ?? ticket.resolutionNote ?? ''}
                          onChange={(e) =>
                            setResolutionNotes((prev) => ({ ...prev, [ticket.id]: e.target.value }))
                          }
                          className="w-full pl-8 pr-3 py-1.5 text-[11px] rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-900 text-slate-800 dark:text-slate-200"
                        />
                      </div>
                      <div className="flex gap-2">
                        {!isResolved && (
                          <button
                            disabled={busy}
                            onClick={() => handleUpdateTicket(ticket, 'In Progress')}
                            className="px-3 py-1.5 rounded-xl border border-amber-300 dark:border-amber-800 text-amber-600 dark:text-amber-400 text-[11px] font-bold hover:bg-amber-500/10 disabled:opacity-50"
                          >
                            In Progress
                          </button>
                        )}
                        <button
                          disabled={busy}
                          onClick={() => handleUpdateTicket(ticket, isResolved ? 'Open' : 'Resolved')}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all disabled:opacity-50 ${
                            isResolved
                              ? 'border border-slate-200 dark:border-navy-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-navy-800'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          }`}
                        >
                          {busy ? 'Saving...' : isResolved ? 'Reopen' : 'Resolve Ticket'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
