import { usePath } from './lib/router';
import { Toasts } from './components/Toasts';
import { Home } from './routes/Home';
import { Room } from './routes/Room';

export function App() {
  const code = usePath().match(/^\/r\/([^/]+)\/?$/)?.[1]?.toUpperCase();
  return (
    <>
      {code ? <Room key={code} code={code} /> : <Home />}
      <Toasts />
    </>
  );
}
