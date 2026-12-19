import { Capacitor } from "@capacitor/core";
import { useState } from "react";
import { serverOrigin } from "@/lib/sync";
import type { Connection } from "@/hooks/journal";
import { allowLocalNetwork } from "@/hooks/localNetwork";

export default function HomeServer({ address, status, syncing, rejected, onConfigure, onSync }: {
  address: string; status: string; syncing: boolean; rejected: boolean;
  onConfigure: (connection: Connection | null) => void; onSync: () => void;
}) {
  const [error, setError] = useState("");
  const suggested = process.env.NODE_ENV === "production" && !Capacitor.isNativePlatform() ? window.location.origin : "";
  async function connect(form: HTMLFormElement) {
    const data = new FormData(form);
    const origin = serverOrigin(String(data.get("address")));
    const token = String(data.get("token")).trim();
    if (!origin) { setError("Use HTTPS or a home network HTTP address."); return; }
    if (!token) { setError("Enter an access token."); return; }
    setError("");
    // An http address is always on the home network (see serverOrigin). An https one might not need the permission.
    const allowed = await allowLocalNetwork();
    if (!allowed && origin.startsWith("http:")) {
      setError("Android is blocking the home network. In Android's settings for Quest Log, allow access to nearby or local network devices, then connect again.");
      return;
    }
    form.reset();
    onConfigure({ address: origin, token });
  }
  return <form className="server-form" onSubmit={event => { event.preventDefault(); void connect(event.currentTarget); }}>
    <p>Connecting merges this journal with the server’s journal. The newest edit to each quest wins.</p>
    <p>Use HTTP only on trusted networks. It sends your quests and token in plain text.</p>
    <label>Server address<input type="url" name="address" required defaultValue={address || suggested} /></label>
    <label>Access token<input type="password" autoComplete="new-password" name="token" required /></label>
    {error && <p role="alert">{error}</p>}
    <div className="backup-actions">
      <button className="red-button">Connect</button>
      <button type="button" disabled={!address || syncing || rejected} onClick={onSync}>Sync now</button>
      <button type="button" disabled={!address} onClick={() => { setError(""); onConfigure(null); }}>Disconnect</button>
    </div>
    <p>{status}</p>
    <p>Disconnect keeps your quests on this device and forgets the token.</p>
  </form>;
}
