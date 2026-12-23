import { useLocalSearchParams } from "expo-router";
import { useAuth, useSessionManager } from "@/shared/session/AuthProvider";
import { ParentStudentScreen } from "@/features/parent/student/components/ParentStudentScreen";

export default function ParentStudentRoute() {
  const { studentId } = useLocalSearchParams<{ studentId: string }>();
  useAuth();
  const manager = useSessionManager();
  return <ParentStudentScreen key={`${studentId}:${manager.getGeneration()}`} studentId={studentId ?? ""} />;
}
