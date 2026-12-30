// Where the team's emails open the Console: its own address once a Console login with an authenticator app is in use, the salon
// website until then (Console login, 30 Dec 2026). Read once for each run.
const WEBSITE = 'https://www.saloqo.com';
const CONSOLE = 'https://console.saloqo.com';
let site = WEBSITE;

export const consoleSite = () => site;
export function setOwnAddress(inUse: boolean): void {
  site = inUse ? CONSOLE : WEBSITE;
}
