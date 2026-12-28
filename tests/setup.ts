// jsdom has no layout. CodeMirror asks for text positions when it scrolls to a line.
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
