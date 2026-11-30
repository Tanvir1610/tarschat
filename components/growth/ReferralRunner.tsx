"use client";

import { useEffect, useRef } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useToast } from "../ui";
import { clearReferral, getDeviceId, readReferral } from "@/lib/tarsid";

/**
 * Invisible helper mounted once the user is signed in:
 *  1. If this browser arrived through an invite link, ask the server to attribute THIS account (once).
 *  2. While the referral is pending, ask the server to re-check whether it now qualifies.
 * The server decides everything; this only triggers the calls.
 */
export function ReferralRunner() {
  const attribute = useMutation(api.referrals.attribute);
  const check = useMutation(api.referrals.checkQualification);
  const attribution = useQuery(api.referrals.myAttribution, {});
  const toast = useToast();
  const tried = useRef(false);

  useEffect(() => {
    if (tried.current) return;
    const code = readReferral();
    if (!code) return;
    tried.current = true;
    attribute({ code, deviceId: getDeviceId() })
      .then((r) => {
        clearReferral();
        if (r.status === "pending") toast(`You joined through @${code}'s invitation 🎉`);
      })
      .catch(() => {
        tried.current = false; // transient failure (e.g. still signing in) — keep the code and retry next load
      });
  }, [attribute, toast]);

  const pending = attribution?.status === "pending";
  useEffect(() => {
    if (!pending) return;
    check().catch(() => {});
    const id = setInterval(() => check().catch(() => {}), 45_000);
    return () => clearInterval(id);
  }, [pending, check]);

  return null;
}
