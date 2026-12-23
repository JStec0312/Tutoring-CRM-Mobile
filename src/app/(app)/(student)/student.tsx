import { StudentOverviewScreen } from "@/features/student/overview/components/overview-screen";
import { useAuth, useSessionManager } from "@/shared/session/AuthProvider";

export default function StudentOverviewRoute() {
  useAuth();
  const manager = useSessionManager();
  return <StudentOverviewScreen key={manager.getGeneration()} />;
}
