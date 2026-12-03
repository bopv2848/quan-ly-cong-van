import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  OutgoingDocument,
  OutgoingVersion,
  UserProfile,
} from "@/types/domain.types";

type UserMini = Pick<UserProfile, "id" | "full_name" | "position_title">;

export async function hydrateOutgoingDocuments(
  admin: SupabaseClient,
  docs: OutgoingDocument[]
): Promise<OutgoingDocument[]> {
  if (docs.length === 0) return [];

  const userIds = Array.from(
    new Set(
      docs
        .flatMap((d) => [
          d.created_by,
          d.content_reviewer_id,
          d.format_reviewer_id,
          d.approver_id,
        ])
        .filter((id): id is string => Boolean(id))
    )
  );
  const versionIds = Array.from(
    new Set(
      docs
        .map((d) => d.current_version_id)
        .filter((id): id is string => Boolean(id))
    )
  );
  const incomingIds = Array.from(
    new Set(
      docs
        .map((d) => d.linked_incoming_id)
        .filter((id): id is string => Boolean(id))
    )
  );
  const relatedIds = Array.from(
    new Set(
      docs
        .map((d) => d.related_outgoing_id)
        .filter((id): id is string => Boolean(id))
    )
  );

  const [usersRes, versionsRes, incomingRes, relatedRes] = await Promise.all([
    userIds.length > 0
      ? admin
          .from("users")
          .select("id, full_name, position_title")
          .in("id", userIds)
      : Promise.resolve({ data: [] }),
    versionIds.length > 0
      ? admin
          .from("outgoing_versions")
          .select("*")
          .in("id", versionIds)
      : Promise.resolve({ data: [] }),
    incomingIds.length > 0
      ? admin
          .from("incoming_documents")
          .select("id, incoming_number, official_symbol, summary")
          .in("id", incomingIds)
      : Promise.resolve({ data: [] }),
    relatedIds.length > 0
      ? admin
          .from("outgoing_documents")
          .select("id, official_symbol, title_summary, amendment_type")
          .in("id", relatedIds)
      : Promise.resolve({ data: [] }),
  ]);

  const userMap = new Map<string, UserMini>(
    ((usersRes.data ?? []) as UserMini[]).map((u) => [u.id, u])
  );
  const versionMap = new Map<string, OutgoingVersion>(
    ((versionsRes.data ?? []) as OutgoingVersion[]).map((v) => [v.id, v])
  );
  const incomingMap = new Map(
    (incomingRes.data ?? []).map((inc) => [inc.id as string, inc])
  );
  const relatedMap = new Map(
    (relatedRes.data ?? []).map((rel) => [rel.id as string, rel])
  );

  return docs.map((doc) => ({
    ...doc,
    creator: userMap.get(doc.created_by) ?? null,
    content_reviewer: doc.content_reviewer_id
      ? userMap.get(doc.content_reviewer_id) ?? null
      : null,
    format_reviewer: doc.format_reviewer_id
      ? userMap.get(doc.format_reviewer_id) ?? null
      : null,
    approver: doc.approver_id ? userMap.get(doc.approver_id) ?? null : null,
    current_version: doc.current_version_id
      ? versionMap.get(doc.current_version_id) ?? null
      : null,
    linked_incoming: doc.linked_incoming_id
      ? (incomingMap.get(doc.linked_incoming_id) as OutgoingDocument["linked_incoming"]) ??
        null
      : null,
    related_outgoing: doc.related_outgoing_id
      ? (relatedMap.get(doc.related_outgoing_id) as OutgoingDocument["related_outgoing"]) ??
        null
      : null,
  }));
}
