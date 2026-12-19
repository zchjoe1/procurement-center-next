// Every other page in the shell has no header actions of its own. Next
// renders this for the slot on a full load of any route without an @actions
// page; see components/app-shell/route-actions.tsx for client navigation.
export default function NoActions() {
  return null
}
