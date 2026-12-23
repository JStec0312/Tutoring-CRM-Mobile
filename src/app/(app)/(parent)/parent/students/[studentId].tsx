import { Redirect, useLocalSearchParams } from "expo-router";

export default function ParentStudentRoute() {
  const { studentId } = useLocalSearchParams<{ studentId: string }>();
  return <Redirect href={{ pathname: "/parent", params: { studentId } }} />;
}
