import { StudentNotificationsScreen } from "@/features/student/notifications/components/notifications-screen";
import { useAuth, useSessionManager } from "@/shared/session/AuthProvider";

export default function NotificationsRoute() {
  useAuth();
  const manager = useSessionManager();
  return <StudentNotificationsScreen key={manager.getGeneration()} />;
}
