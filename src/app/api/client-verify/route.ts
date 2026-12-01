import {
  buildBlockedResponse,
  recordHoneypotTrigger,
} from "@/shared/server/honeypot";

export const dynamic = "force-dynamic";

function handleTrap(request: Request): Response {
  const reason =
    request.method === "GET" || request.method === "HEAD"
      ? "trap_link"
      : "trap_form";
  recordHoneypotTrigger(request, reason);
  return buildBlockedResponse(request, { setTrapCookie: true });
}

export {
  handleTrap as GET,
  handleTrap as HEAD,
  handleTrap as POST,
  handleTrap as PUT,
  handleTrap as PATCH,
  handleTrap as DELETE,
};
