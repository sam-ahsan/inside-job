import { usePrefs } from '../store/prefs';
import { Button, Sheet, Toggle } from './ui';

export function SettingsSheet({ onClose, onLeave }: { onClose: () => void; onLeave: () => void }) {
  const prefs = usePrefs();
  return (
    <Sheet title="Settings" onClose={onClose}>
      <Toggle label="Sound" checked={prefs.sound} onChange={prefs.setSound} />
      <Toggle label="Reduce motion" hint="Cards and stamps appear without moving" checked={prefs.reducedMotion} onChange={prefs.setReducedMotion} />
      <Button variant="danger" className="mt-4 w-full" onClick={onLeave}>
        Leave room
      </Button>
    </Sheet>
  );
}
