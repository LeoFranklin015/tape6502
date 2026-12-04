import { T } from '@/lib/client/i18n';

/** Keyboard map. Player 2 keys only matter for the 2-player cartridges. */
export function Controls({ two }: { two: boolean }) {
  return (
    <div>
      <h2 className="h3"><T k="controls">Controls</T></h2>
      <table className="keys">
        <thead><tr><td /><td><T k="move">Move</T></td><td><T k="action">Action</T></td></tr></thead>
        <tbody>
          <tr><th scope="row">{two ? 'P1' : <T k="keyboard">Keyboard</T>}</th><td><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>{!two && <> / <kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd></>}</td><td><kbd>Space</kbd></td></tr>
          {two && <tr><th scope="row">P2</th><td><kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd></td><td><kbd>Enter</kbd></td></tr>}
          <tr><th scope="row"><T k="touch">Touch</T></th><td><T k="swipe">Swipe the screen or use the d-pad</T></td><td><T k="tapStart">Tap the screen or Start</T></td></tr>
        </tbody>
      </table>
    </div>
  );
}
