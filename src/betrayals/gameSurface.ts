import './gameSurface.css'

const editableField = 'input, textarea, [contenteditable]:not([contenteditable="false"])'

export function protectBetrayalsGameSurface(document: Document) {
  document.documentElement.dataset.betrayalsGameSurface = ''

  function onContextMenu(event: MouseEvent) {
    if (event.target instanceof Element && !event.target.closest(editableField)) {
      event.preventDefault()
    }
  }

  function onDragStart(event: DragEvent) {
    if (event.target instanceof Element && event.target.closest('img, picture, video')) {
      event.preventDefault()
    }
  }

  document.addEventListener('contextmenu', onContextMenu)
  document.addEventListener('dragstart', onDragStart)
  return () => {
    delete document.documentElement.dataset.betrayalsGameSurface
    document.removeEventListener('contextmenu', onContextMenu)
    document.removeEventListener('dragstart', onDragStart)
  }
}
