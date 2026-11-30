import type { Metadata } from "next";
import { fetchQuery } from "convex/nextjs";
import { api } from "@/convex/_generated/api";
import { ProfileView } from "@/components/growth/ProfileView";

type Props = { params: Promise<{ username: string }> };

// Link previews (WhatsApp, X, iMessage…) — fetched signed-out, so only genuinely public profiles are described
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  try {
    const data = await fetchQuery(api.profiles.getPublicProfile, { username });
    if (data.status === "ok") {
      const title = `${data.profile.name} (@${data.profile.username}) on TarsChat`;
      const description = data.profile.bio || `Add @${data.profile.username} on TarsChat and start chatting.`;
      return { title, description, openGraph: { title, description, type: "profile" }, twitter: { card: "summary", title, description } };
    }
  } catch {
    /* fall through to the generic title */
  }
  return { title: "TarsChat profile", description: "Find and chat with people on TarsChat." };
}

export default async function ProfilePage({ params }: Props) {
  const { username } = await params;
  return <ProfileView username={decodeURIComponent(username)} />;
}
