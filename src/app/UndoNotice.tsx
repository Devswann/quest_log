export default function UndoNotice({ message, undoLabel, onUndo, onDismiss }: { message: string; undoLabel: string; onUndo: () => void; onDismiss: () => void }) {
  return <div className="undo-notice">
    <p>{message}</p>
    <button onClick={onUndo}>{undoLabel}</button>
    <button onClick={onDismiss}>Dismiss</button>
  </div>;
}
