import React, { useState, useEffect } from "react";
import { 
  Users, 
  Building2, 
  ShieldCheck, 
  Search, 
  Filter, 
  UserPlus, 
  Sparkles, 
  CheckCircle2, 
  Mail, 
  Lock, 
  Clock, 
  ArrowUpRight,
  RefreshCw,
  Loader2,
  AlertCircle
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface ProfileItem {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  created_at: string;
  organization_id: string;
  organization_name?: string;
  email?: string;
  role?: string;
}

interface PilotAppItem {
  id: string;
  name: string;
  org_name: string;
  role: string;
  phone: string;
  email: string | null;
  org_type: string;
  customer_count: string;
  payment_methods: string[];
  staff_count: string;
  recording_method: string;
  biggest_difficulty: string;
  desired_features: string[];
  status: string;
  created_at: string;
}

export default function AdminScreen() {
  const [loading, setLoading] = useState(true);
  const [usersList, setUsersList] = useState<ProfileItem[]>([]);
  const [pilotApps, setPilotApps] = useState<PilotAppItem[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [orgCount, setOrgCount] = useState(0);
  const [newAdminEmail, setNewAdminEmail] = useState("admin2026@gmail.com");
  const [newAdminPwd, setNewAdminPwd] = useState("Admin2026@#");
  const [creatingAdmin, setCreatingAdmin] = useState(false);

  const fetchAdminData = async () => {
    setLoading(true);
    try {
      // Fetch pilot applications survey responses
      const { data: pilotData, error: pilotErr } = await supabase.rpc("get_admin_pilot_applications" as any);
      if (!pilotErr && pilotData && Array.isArray(pilotData)) {
        setPilotApps(pilotData as PilotAppItem[]);
      } else {
        // Fallback query if RPC not ready
        const { data: rawPilot } = await (supabase as any).from("pilot_applications").select("*").order("created_at", { ascending: false });
        if (rawPilot) setPilotApps(rawPilot as PilotAppItem[]);
      }

      // Call SECURITY DEFINER RPC to get ALL users across ALL organizations (bypasses RLS)
      console.log("[AdminScreen] Calling get_admin_user_directory RPC...");
      const { data: rpcUsers, error: rpcErr } = await supabase.rpc("get_admin_user_directory" as any);

      console.log("[AdminScreen] RPC result:", { rpcUsers, rpcErr });

      if (rpcErr) {
        console.error("[AdminScreen] RPC error:", rpcErr.message, rpcErr.details, rpcErr.hint);
        toast.error("Admin directory RPC failed: " + rpcErr.message + ". Please ensure the get_admin_user_directory function exists in Supabase.");
      }

      if (!rpcErr && rpcUsers && Array.isArray(rpcUsers) && rpcUsers.length > 0) {
        const formatted: ProfileItem[] = rpcUsers.map((u: any) => ({
          id: u.id,
          email: u.email,
          full_name: u.full_name || u.email?.split("@")[0] || "User",
          avatar_url: u.avatar_url || null,
          created_at: u.created_at,
          organization_id: u.organization_id || u.id,
          organization_name: u.organization_name || "Workspace",
          role: u.role || "member",
        }));
        setUsersList(formatted);

        // Count unique orgs from the RPC results (bypasses RLS)
        const uniqueOrgs = new Set(rpcUsers.map((u: any) => u.organization_id).filter(Boolean));
        setOrgCount(uniqueOrgs.size || formatted.length);
        setLoading(false);
        return;
      }

      // Fallback: if RPC returns empty or fails, try profiles (RLS-restricted, will only show own org)
      console.warn("[AdminScreen] RPC returned no data, falling back to profiles query (RLS-restricted)");
      const { data: profiles, error: profileErr } = await supabase
        .from("profiles")
        .select(`
          id,
          full_name,
          avatar_url,
          created_at,
          organization_id,
          organizations:organization_id (
            name
          )
        `)
        .order("created_at", { ascending: false });

      if (profileErr) throw profileErr;

      const { data: roles } = await supabase.from("user_roles").select("*");
      const { count: totalOrgs } = await supabase
        .from("organizations")
        .select("*", { count: "exact", head: true });

      setOrgCount(totalOrgs || 0);

      const formatted: ProfileItem[] = (profiles || []).map((p: any) => {
        const uRole = roles?.find((r: any) => r.user_id === p.id)?.role || "member";
        return {
          id: p.id,
          full_name: p.full_name || "Anonymous User",
          avatar_url: p.avatar_url,
          created_at: p.created_at,
          organization_id: p.organization_id,
          organization_name: p.organizations?.name || "Workspace",
          role: uRole,
        };
      });

      setUsersList(formatted);
    } catch (err: any) {
      console.error("[AdminScreen] Error fetching admin data:", err);
      toast.error(err.message || "Failed to load admin data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminData();

    // Real-time channel listener for profiles, organizations, and user_roles
    const channel = supabase
      .channel("admin-screen-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "profiles" },
        () => fetchAdminData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "organizations" },
        () => fetchAdminData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "user_roles" },
        () => fetchAdminData()
      )
      .subscribe();

    // Auto-sync polling every 10 seconds so all new upcoming signups appear automatically
    const interval = setInterval(() => {
      fetchAdminData();
    }, 10000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, []);

  const handleCreateAdminUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingAdmin(true);
    try {
      const { error } = await supabase.auth.signUp({
        email: newAdminEmail,
        password: newAdminPwd,
        options: {
          data: {
            full_name: "Admin User",
            organization_name: "Admin Workspace",
          },
        },
      });

      if (error) throw error;
      toast.success(`Admin user ${newAdminEmail} account registered successfully!`);
      fetchAdminData();
    } catch (err: any) {
      toast.error(err.message || "Failed to create admin user");
    } finally {
      setCreatingAdmin(false);
    }
  };

  const filteredUsers = usersList.filter((u) => {
    const matchesSearch =
      (u.full_name && u.full_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (u.organization_name && u.organization_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
      u.id.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole = roleFilter === "all" || u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  return (
    <div className="space-y-8 font-sans p-2 sm:p-4 text-[#010101]">
      {/* ─── HEADER BAR ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e6e4dc] pb-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#fcdcc5] bg-[#fff8f5] text-[#7c2d12] text-xs font-bold mb-2">
            <ShieldCheck className="w-3.5 h-3.5 text-[#e8562a]" />
            <span>Super Admin Center</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#010101]">
            Platform Overview & Admin Control
          </h1>
          <p className="text-xs sm:text-sm text-[#525252] mt-1 font-normal">
            Track user signups, manage administrative credentials, and monitor organization activity.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            onClick={fetchAdminData}
            variant="outline"
            size="sm"
            className="rounded-full border-[#d4d4d4] hover:bg-neutral-100 text-xs font-semibold gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* ─── STATS SUMMARY CARDS ─── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#e6e4dc] rounded-2xl p-5 shadow-2xs">
          <div className="flex items-center justify-between text-[#737373] text-xs font-bold uppercase tracking-wider mb-2">
            <span>Total Signups</span>
            <div className="w-8 h-8 rounded-xl bg-[#e8562a]/10 text-[#e8562a] flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-[#010101] tracking-tight">
            {loading ? "..." : usersList.length}
          </div>
          <div className="text-[11px] text-[#525252] mt-1 flex items-center gap-1 font-medium">
            <span className="text-[#16a34a] font-bold">Live Sync</span> registered profiles
          </div>
        </div>

        <div className="bg-white border border-[#e6e4dc] rounded-2xl p-5 shadow-2xs">
          <div className="flex items-center justify-between text-[#737373] text-xs font-bold uppercase tracking-wider mb-2">
            <span>Organizations</span>
            <div className="w-8 h-8 rounded-xl bg-[#0ba4db]/10 text-[#0ba4db] flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-[#010101] tracking-tight">
            {loading ? "..." : orgCount}
          </div>
          <div className="text-[11px] text-[#525252] mt-1 flex items-center gap-1 font-medium">
            Active workspace accounts
          </div>
        </div>

        <div className="bg-white border border-[#e6e4dc] rounded-2xl p-5 shadow-2xs">
          <div className="flex items-center justify-between text-[#737373] text-xs font-bold uppercase tracking-wider mb-2">
            <span>Admins</span>
            <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-600 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-[#010101] tracking-tight">
            {loading ? "..." : usersList.filter((u) => u.role === "admin" || u.role === "super_admin").length}
          </div>
          <div className="text-[11px] text-[#525252] mt-1 flex items-center gap-1 font-medium">
            Admin privileges enabled
          </div>
        </div>

        <div className="bg-white border border-[#e6e4dc] rounded-2xl p-5 shadow-2xs">
          <div className="flex items-center justify-between text-[#737373] text-xs font-bold uppercase tracking-wider mb-2">
            <span>Survey Applications</span>
            <div className="w-8 h-8 rounded-xl bg-[#e8562a]/10 text-[#e8562a] flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-[#010101] tracking-tight">
            {loading ? "..." : pilotApps.length}
          </div>
          <div className="text-[11px] text-[#525252] mt-1 flex items-center gap-1 font-medium">
            Submitted trial requests
          </div>
        </div>
      </div>

      {/* ─── PILOT APPLICATIONS & SURVEY RESPONSES TABLE ─── */}
      <div className="bg-white border border-[#e6e4dc] rounded-3xl p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#fff8f5] border border-[#fcdcc5] text-[#7c2d12] text-xs font-bold mb-1">
              <Sparkles className="w-3.5 h-3.5 text-[#e8562a]" /> Early Access Requests
            </div>
            <h3 className="text-lg font-bold text-[#010101] tracking-tight">Pilot Applications & Survey Submissions</h3>
            <p className="text-xs text-[#737373]">Live responses submitted by institutions via the Early Access Trial survey.</p>
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-[#e6e4dc]">
          <table className="w-full text-left text-xs font-sans">
            <thead className="bg-[#faf9f5] border-b border-[#e6e4dc] text-[#737373] uppercase tracking-wider font-bold text-[10px]">
              <tr>
                <th className="py-3 px-4">Applicant / Org</th>
                <th className="py-3 px-4">Org Type & Role</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Customer Size</th>
                <th className="py-3 px-4">Payment Methods</th>
                <th className="py-3 px-4">Biggest Difficulty</th>
                <th className="py-3 px-4 text-right">Submitted At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e6e4dc] text-[#010101]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-neutral-500">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#e8562a]" />
                    <span>Loading pilot applications...</span>
                  </td>
                </tr>
              ) : pilotApps.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-neutral-500 font-medium">
                    No pilot survey applications received yet.
                  </td>
                </tr>
              ) : (
                pilotApps.map((app) => (
                  <tr key={app.id} className="hover:bg-neutral-50/80 transition-colors">
                    <td className="py-3.5 px-4">
                      <p className="font-bold text-[#010101]">{app.name}</p>
                      <p className="text-[11px] text-[#737373] font-semibold">{app.org_name}</p>
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="inline-block px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold mb-0.5">
                        {app.org_type}
                      </span>
                      <p className="text-[10px] text-[#525252]">{app.role}</p>
                    </td>

                    <td className="py-3.5 px-4">
                      <p className="font-mono text-xs text-[#010101]">{app.phone}</p>
                      {app.email && <p className="text-[10px] text-blue-600 font-mono">{app.email}</p>}
                    </td>

                    <td className="py-3.5 px-4 font-semibold text-[#525252]">
                      {app.customer_count || "N/A"}
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {(app.payment_methods || []).map((m, idx) => (
                          <span key={idx} className="bg-neutral-100 text-neutral-700 text-[9px] font-bold px-1.5 py-0.5 rounded">
                            {m}
                          </span>
                        ))}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 max-w-xs text-[11px] text-[#525252] truncate">
                      {app.biggest_difficulty || "None specified"}
                    </td>

                    <td className="py-3.5 px-4 text-right text-[10px] text-[#737373]">
                      {new Date(app.created_at).toLocaleDateString()} {new Date(app.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ─── QUICK ADMIN SEED / REGISTRATION PANEL ─── */}
      <div className="bg-linear-to-r from-neutral-900 to-neutral-800 text-white rounded-3xl p-6 sm:p-8 border border-neutral-700 shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-neutral-700 pb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-orange-500/20 border border-orange-500/30 text-orange-400 text-xs font-bold mb-2">
              <Sparkles className="w-3 h-3" /> Admin Account Provisioning
            </div>
            <h3 className="text-xl font-bold tracking-tight text-white">Create / Seed Dedicated Admin Account</h3>
            <p className="text-xs text-neutral-300">Quickly register or seed the specified admin account credentials below.</p>
          </div>

          <form onSubmit={handleCreateAdminUser} className="flex flex-wrap items-center gap-3">
            <div className="space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-neutral-400 font-semibold block">Email</span>
              <Input
                type="email"
                value={newAdminEmail}
                onChange={(e) => setNewAdminEmail(e.target.value)}
                className="bg-neutral-800 border-neutral-700 text-white text-xs h-9 w-48 rounded-xl"
                placeholder="admin2026@gmail.com"
              />
            </div>
            <div className="space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-neutral-400 font-semibold block">Password</span>
              <Input
                type="text"
                value={newAdminPwd}
                onChange={(e) => setNewAdminPwd(e.target.value)}
                className="bg-neutral-800 border-neutral-700 text-white text-xs h-9 w-36 rounded-xl"
                placeholder="Admin2026@#"
              />
            </div>
            <Button
              type="submit"
              disabled={creatingAdmin}
              className="bg-[#e8562a] hover:bg-[#d44820] text-white font-bold text-xs h-9 rounded-xl px-4 mt-5 cursor-pointer"
            >
              {creatingAdmin ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" /> : <UserPlus className="w-3.5 h-3.5 mr-1.5" />}
              Provision Admin
            </Button>
          </form>
        </div>

        <div className="text-xs text-neutral-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>Existing admin users will be granted admin access automatically upon signup through the trigger mechanism.</span>
        </div>
      </div>

      {/* ─── REGISTERED USERS & SIGNUPS MONITOR TABLE ─── */}
      <div className="bg-white border border-[#e6e4dc] rounded-3xl p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-[#010101] tracking-tight">Registered Users & Signups</h3>
            <p className="text-xs text-[#737373]">Live view of all users and organizations signed up on Todellaa.</p>
          </div>

          <div className="flex items-center gap-3">
            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search user or org..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 pr-4 py-2 border border-[#e6e4dc] rounded-full text-xs bg-white text-[#010101] focus:outline-none focus:ring-2 focus:ring-[#e8562a] w-48 sm:w-64"
              />
            </div>

            {/* Role Filter */}
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="px-3 py-2 border border-[#e6e4dc] rounded-full text-xs bg-white text-[#010101] focus:outline-none focus:ring-2 focus:ring-[#e8562a]"
            >
              <option value="all">All Roles</option>
              <option value="admin">Admins</option>
              <option value="member">Members</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-2xl border border-[#e6e4dc]">
          <table className="w-full text-left text-xs font-sans">
            <thead className="bg-[#faf9f5] border-b border-[#e6e4dc] text-[#737373] uppercase tracking-wider font-bold text-[10px]">
              <tr>
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">Organization</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Joined Date</th>
                <th className="py-3 px-4 text-right">User ID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e6e4dc] text-[#010101]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-neutral-500">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#e8562a]" />
                    <span>Loading registered users...</span>
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-neutral-500 font-medium">
                    No registered users match your search criteria.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => (
                  <tr key={user.id} className="hover:bg-neutral-50/80 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-orange-100 text-[#e8562a] font-bold text-xs flex items-center justify-center shrink-0">
                          {(user.full_name || "U").charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-bold text-[#010101] text-xs">{user.full_name || "User"}</p>
                          <p className="text-[10px] text-[#737373]">{user.email ? user.email : `ID: ${user.id.slice(0, 8)}...`}</p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 font-semibold text-[#404040]">
                      <div className="flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-[#737373]" />
                        <span>{user.organization_name}</span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        user.role === "admin" || user.role === "super_admin"
                          ? "bg-purple-100 text-purple-700"
                          : "bg-neutral-100 text-neutral-700"
                      }`}>
                        {user.role}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-[#525252]">
                      <div className="flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[#737373]" />
                        <span>{new Date(user.created_at).toLocaleDateString()}</span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right font-mono text-[10px] text-[#737373]">
                      {user.id}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
