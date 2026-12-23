import { useState } from "react";
import { Text, View } from "react-native";
import { WorkspaceButton, workspaceStyles as ui } from "@/shared/components/ui/workspace-controls";
import type { LinkedStudent } from "../api/parent-connections";

export function ParentStudentPicker({ students, selected, onSelect }: {
  students: LinkedStudent[];
  selected: LinkedStudent;
  onSelect: (studentId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return <View style={ui.stack}>
    <Text style={ui.body}>Student</Text>
    <WorkspaceButton label={selected.displayName} onPress={() => setOpen(!open)} />
    {open && students.map(student => <WorkspaceButton key={student.studentId} label={student.displayName}
      onPress={() => { onSelect(student.studentId); setOpen(false); }} />)}
  </View>;
}
