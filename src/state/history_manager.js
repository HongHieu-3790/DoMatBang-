import { stripDerivedDoc, stripDerivedRoom } from './schema.js';

const HISTORY_MAX = 60;
const DOC_HISTORY_MAX = 20;

export class HistoryManager {
  constructor(idb) {
    this.idb = idb;
    this.roomUndo = new Map();
    this.roomRedo = new Map();
    this.docUndo = [];
    this.docRedo = [];
  }

  clearAll() {
    this.roomUndo.clear();
    this.roomRedo.clear();
    this.docUndo = [];
    this.docRedo = [];
  }

  pushRoom(roomId, room) {
    if (!room) return;
    const stack = this.roomUndo.get(roomId) || [];
    stack.push(JSON.stringify(stripDerivedRoom(room)));
    if (stack.length > HISTORY_MAX) stack.shift();
    this.roomUndo.set(roomId, stack);
    this.roomRedo.set(roomId, []);
    this.idb?.appendWal?.({ op: 'room_snap', room_id: roomId }).catch(() => {});
  }

  pushDoc(doc, op = 'rooms') {
    this.docUndo.push({ op, snap: JSON.stringify(stripDerivedDoc(doc)) });
    if (this.docUndo.length > DOC_HISTORY_MAX) this.docUndo.shift();
    this.docRedo = [];
    this.idb?.appendWal?.({ op, room_id: doc.active_room_id }).catch(() => {});
  }

  popRoomUndo(roomId, currentRoom) {
    const stack = this.roomUndo.get(roomId) || [];
    if (!stack.length || !currentRoom) return null;
    const fut = this.roomRedo.get(roomId) || [];
    fut.push(JSON.stringify(stripDerivedRoom(currentRoom)));
    this.roomRedo.set(roomId, fut);
    return JSON.parse(stack.pop());
  }

  popRoomRedo(roomId, currentRoom) {
    const fut = this.roomRedo.get(roomId) || [];
    if (!fut.length || !currentRoom) return null;
    const stack = this.roomUndo.get(roomId) || [];
    stack.push(JSON.stringify(stripDerivedRoom(currentRoom)));
    this.roomUndo.set(roomId, stack);
    return JSON.parse(fut.pop());
  }

  popDocUndo(currentDoc) {
    if (!this.docUndo.length) return null;
    this.docRedo.push({ op: 'rooms', snap: JSON.stringify(stripDerivedDoc(currentDoc)) });
    return JSON.parse(this.docUndo.pop().snap);
  }

  popDocRedo(currentDoc) {
    if (!this.docRedo.length) return null;
    this.docUndo.push({ op: 'rooms', snap: JSON.stringify(stripDerivedDoc(currentDoc)) });
    return JSON.parse(this.docRedo.pop().snap);
  }
}
