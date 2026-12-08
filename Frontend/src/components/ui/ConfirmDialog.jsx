import Modal from "./Modal.jsx";
import Button from "./Button.jsx";

// A yes or no question before something happens. A short card at the bottom on a
// phone, not the full screen a Modal takes there. Focus starts on the safe answer,
// and Escape or a tap outside gives it too.
function ConfirmDialog({ title, message, confirmLabel, cancelLabel, onConfirm, onCancel }) {
  return (
    <Modal open onClose={onCancel} title={title} size="sm" hideClose panelClassName="h-auto rounded-t-2xl border-t">
      <p className="text-sm text-text-muted">{message}</p>
      <div className="mt-5 flex gap-2">
        <Button variant="secondary" full onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button variant="danger" full onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

export default ConfirmDialog;
