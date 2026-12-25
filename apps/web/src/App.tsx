import { useEffect } from 'react';
import { MotionConfig } from 'motion/react';
import { usePath } from './lib/router';
import { Announcer } from './components/Announcer';
import { Toasts } from './components/Toasts';
import { Home } from './routes/Home';
import { Room } from './routes/Room';
import { useCalm } from './store/prefs';

export function App() {
  const code = usePath().match(/^\/r\/([^/]+)\/?$/)?.[1]?.toUpperCase();
  const calm = useCalm();
  // index.css turns CSS animations off with this; MotionConfig does the same for Motion's.
  useEffect(() => {
    document.documentElement.toggleAttribute('data-calm', calm);
  }, [calm]);
  return (
    <MotionConfig reducedMotion={calm ? 'always' : 'never'}>
      {code ? <Room key={code} code={code} /> : <Home />}
      <Announcer />
      <Toasts />
    </MotionConfig>
  );
}
