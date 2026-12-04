/**
 * Event handlers to enforce manual typing on sensitive password inputs
 * by blocking copy, cut, paste, and drag-and-drop actions.
 */
export const noCopyPasteProps = {
  onCopy: (e) => e.preventDefault(),
  onCut: (e) => e.preventDefault(),
  onPaste: (e) => e.preventDefault(),
  onDrop: (e) => e.preventDefault(),
};
