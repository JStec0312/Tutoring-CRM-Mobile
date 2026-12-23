import { useAuth, useSessionManager } from "@/shared/session/AuthProvider";
import { ParentConnections } from "./connections/components/ParentConnections";

export function ParentDashboard() {
  useAuth();
  const manager = useSessionManager();
  return <ParentConnections key={manager.getGeneration()} />;
}
