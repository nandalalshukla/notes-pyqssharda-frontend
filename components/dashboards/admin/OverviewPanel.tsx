import { SectionCard } from "@/components/dashboards/SectionCard";

interface OverviewPanelProps {
  totalUsers: number;
  emailVerifiedCount: number;
  totalMods: number;
}

export default function OverviewPanel({
  totalUsers,
  emailVerifiedCount,
  totalMods,
}: OverviewPanelProps) {
  const verifiedPercentage =
    totalUsers > 0 ? Math.round((emailVerifiedCount / totalUsers) * 100) : 0;
  const modCoveragePercentage =
    totalUsers > 0 && totalMods > 0
      ? Math.round((totalMods / totalUsers) * 100)
      : 0;

  return (
    <div className="mt-8 space-y-6">
      <SectionCard title="Quick Stats" description="Platform health at a glance">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <div className="p-4 border border-border rounded-xl">
            <p className="text-sm text-muted-foreground">Email Verified</p>
            <p className="text-2xl font-bold text-foreground">
              {emailVerifiedCount}
            </p>
          </div>
          <div className="p-4 border border-border rounded-xl">
            <p className="text-sm text-muted-foreground">Verified Users</p>
            <p className="text-2xl font-bold text-foreground">
              {verifiedPercentage}%
            </p>
          </div>
          <div className="p-4 border border-border rounded-xl">
            <p className="text-sm text-muted-foreground">Mod Coverage</p>
            <p className="text-2xl font-bold text-foreground">
              {modCoveragePercentage}%
            </p>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
