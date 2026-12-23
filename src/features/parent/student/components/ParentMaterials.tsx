import { useCallback } from "react";
import { Text } from "react-native";
import type { ApiClient } from "@/shared/api/api-client";
import { useWorkspaceQuery } from "@/shared/models/use-workspace-query";
import { workspaceStyles as ui } from "@/shared/components/ui/workspace-controls";
import { StudentTable, StudentQueryFeedback } from "@/features/student/workspace";
import { MaterialDownloadButton } from "@/features/student/materials";
import { getMaterials } from "@/features/tutor/materials/api/materials";

export function ParentMaterials({ agreementId, tutorName }: { agreementId: string; tutorName: string }) {
  const load = useCallback((api: ApiClient, signal: AbortSignal) => getMaterials(api, agreementId, signal), [agreementId]);
  const query = useWorkspaceQuery(load);
  return <>
    <StudentQueryFeedback {...query} />
    {query.data && <StudentTable label="Student learning materials" headings={["Material", "Uploaded by", "Download"]}
      rows={query.data.map(material => {
        let uploadedBy = "Student";
        if (material.uploadedByTutor) uploadedBy = tutorName;
        return { key: material.materialId, cells: [material.title, uploadedBy,
          <MaterialDownloadButton key={material.materialId} material={material} />] };
      })} />}
    {query.data?.length === 0 && <Text style={ui.body}>No shared materials for this agreement.</Text>}
  </>;
}
