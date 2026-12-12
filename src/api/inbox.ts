import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { useKey } from "./queries";

/** One message in the signed-in person's inbox here. */
export interface InboxMessage {
  id: string;
  messageClass: "EMERGENCY" | "LEGAL" | "TRANSACTIONAL" | "REMINDER" | "CONVERSATION";
  title: string;
  body: string | null;
  link: string | null;
  sendAt: string;
  readAt: string | null;
}

/** The bell's number: checked every minute and whenever the window comes back into focus. */
export function useUnread() {
  const api = useApi();
  return useQuery({
    queryKey: useKey("inbox", "unread"),
    queryFn: () => api.get<{ unread: number }>("/v1/me/notifications/unread"),
    refetchInterval: 60_000,
    select: (answer) => answer.unread,
  });
}

export function useInbox() {
  const api = useApi();
  return useQuery({
    queryKey: useKey("inbox", "messages"),
    queryFn: () => api.get<InboxMessage[]>("/v1/me/notifications", { limit: "100" }),
  });
}

/** One message read, or (no id) everything read. */
export function useMarkRead() {
  const api = useApi();
  const client = useQueryClient();
  const inbox = useKey("inbox");
  return useMutation({
    mutationFn: async (id?: string): Promise<void> => {
      if (id) await api.post<void>(`/v1/me/notifications/${id}/read`);
      else await api.post<{ unread: number }>("/v1/me/notifications/read", {});
    },
    onSettled: () => client.invalidateQueries({ queryKey: inbox }),
  });
}

/** Where in the console a message's link leads, if anywhere (jobs belong to vendors, not the console). */
export function consolePath(link: string | null): string | null {
  if (!link) return null;
  const path = link.split("?")[0] ?? link;
  if (/^\/leases\/[^/]+(\/[a-z-]+)?$/.test(path)) return path;
  if (/^\/service-requests\/[^/]+$/.test(path)) return path;
  if (/^\/(tour-requests|applications)\/[^/]+$/.test(path)) return path;
  return null;
}
