import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { CurrentLesson } from '../api/get-current-lesson';
import { WorkspaceCard, workspaceStyles as ui } from '@/shared/components/ui/workspace-controls';
import { LessonVideoCall } from '@/shared/video-call/components/lesson-video-call';
import { LessonWhiteboard } from '@/shared/whiteboard/components/lesson-whiteboard';

const sections = ['Video', 'Whiteboard', 'Materials'] as const;
type Section = (typeof sections)[number];

type LiveLessonRoomProps = {
  lesson: CurrentLesson;
  actions?: ReactNode;
};

export function LiveLessonRoom({ lesson, actions }: LiveLessonRoomProps) {
  let initialSection: Section = 'Materials';
  if (lesson.studentHasAccount) {
    initialSection = 'Video';
  }
  const [section, setSection] = useState<Section>(initialSection);
  const availableSections = sections.filter(name => lesson.studentHasAccount || name === 'Materials');
  let activeSection = section;
  if (!lesson.studentHasAccount) {
    activeSection = 'Materials';
  }

  return <View style={ui.stack}>
    <Text style={ui.body}>ACTIVE</Text>
    <WorkspaceCard title={lesson.subject} detail={`Student: ${lesson.studentDisplayName}`} />
    <ScrollView horizontal contentContainerStyle={styles.sections}>
      {availableSections.map(name => <Pressable
        key={name}
        accessibilityRole="button"
        accessibilityState={{ selected: activeSection === name }}
        onPress={() => setSection(name)}
        style={[styles.section, activeSection === name && styles.selectedSection]}
      ><Text style={ui.body}>{name}</Text></Pressable>)}
    </ScrollView>
    {lesson.studentHasAccount && <View style={[styles.panel, activeSection !== 'Video' && styles.hidden]}>
      <LessonVideoCall lessonId={lesson.lessonId} />
    </View>}
    {lesson.studentHasAccount && <View style={[styles.panel, activeSection !== 'Whiteboard' && styles.hidden]}>
      <LessonWhiteboard  lessonId={lesson.lessonId}  key={lesson.lessonId} />
    </View>}
    {activeSection === 'Materials' && <WorkspaceCard title="Materials" detail="Lesson materials are not available in this room yet." />}
    <WorkspaceCard title="Lesson participants" detail={`Tutor: ${lesson.tutorUserName} · Student: ${lesson.studentDisplayName}`} />
    {actions}
  </View>;
}

const styles = StyleSheet.create({
  sections: { flexDirection: 'row', gap: 8 },
  section: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, borderBottomWidth: 3, borderBottomColor: 'transparent' },
  selectedSection: { borderBottomColor: '#292929', backgroundColor: '#e3e3e3' },
  panel: { minHeight: 160, width: '100%', borderColor: '#ccc', borderWidth: 1 },
  hidden: { display: 'none' },
});
