export default function AlertModal({ isOpen, title, message, onClose, icon: Icon }) {
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop">
      <div className="modal">
        <div className="modal-accent" />
        <h2 className="title-with-icon">
          {Icon ? <Icon size={20} className="modal-icon" /> : null}
          <span>{title}</span>
        </h2>
        <p>{message}</p>
        <button onClick={onClose}>Acknowledge</button>
      </div>
    </div>
  );
}
