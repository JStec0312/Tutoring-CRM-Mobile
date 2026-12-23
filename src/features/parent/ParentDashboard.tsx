import { useLocalSearchParams } from "expo-router";
import { useAuth, useSessionManager } from "@/shared/session/AuthProvider";
import { ParentConnections } from "./connections/components/ParentConnections";

export function ParentDashboard() {
  const { studentId } = useLocalSearchParams<{ studentId?: string }>();
  useAuth();
  const manager = useSessionManager();
  return <ParentConnections key={`${manager.getGeneration()}:${studentId ?? ""}`} initialStudentId={studentId} />;
}
