"""Find geometric descendants by replaying two temporary native histories."""
from contextlib import ExitStack
from math import ulp

import FreeCAD as App

import cad
import finishes
import parts
import profiles
import treeops


def _id(event):
    group, i, row = event
    if group == "features":
        return row["id"]
    return ("@s" if group == "operations" else "@f") + str(i)


def _prefix(stack, model, history):
    # Counts still refer to the original tree. parts.build suppresses inactive
    # parents and remaps the counts, exactly as in the main geometry request.
    prefix = dict(model, operations=[], finishing=[], features=[])
    prefix.pop('draftSketches', None)
    for group, _, row in history:
        prefix[group].append(row)
    doc, tip = parts.build(prefix)
    stack.callback(App.closeDocument, doc.Name)
    return tip


class _Trial:
    """Leave just the previous tip on a rejected, skipped or disabled trial."""
    def __init__(self, tip):
        self.tip = tip
        self.doc = tip.Document
        self.old = {o.Name for o in self.doc.Objects}

    def apply(self, event):
        group, i, row = event
        if group == "features":
            return cad.append_cut(self.doc, self.tip, row, i+1)
        if group == "operations":
            return profiles.make(self.doc, row, self.tip)
        return finishes.make(self.doc, self.tip, [row])

    def discard(self):
        # Drop dependants before their tools. Stock-cut dimensions have unique
        # original indices and are never reused in this temporary document.
        for name in reversed([o.Name for o in self.doc.Objects if o.Name not in self.old]):
            self.doc.removeObject(name)
        self.tip.Visibility = True
        self.doc.recompute()


def _delta(before, after, group):
    # Intersect with real material: a through cutter may be longer over a
    # distant boss and still remove exactly the same local material.
    if group != "finishing":
        tool = after.Tool.Shape
        if after.TypeId == "Part::Cut":
            return (tool.common(before.Shape),)
        return (tool.cut(before.Shape),)
    # A mirror, draft, fillet, etc. may add and remove material together.
    return after.Shape.cut(before.Shape), before.Shape.cut(after.Shape)


def _same_change(a, a1, b, b1, event, zones):
    group, _, row = event
    # Fixed tools away from all known changes cannot interact with them.
    # A next-face or through limit can be chosen from the entire body.
    if (zones is not None and group != "finishing"
            and row.get("end") not in ("next", "through", "both")
            and not any(zone.intersect(t.Tool.Shape.BoundBox)
                        for t in (a1, b1) for zone in zones)):
        return True
    va, va1, vb, vb1 = (obj.Shape.Volume for obj in (a, a1, b, b1))
    da, db = va1-va, vb1-vb
    tol = max(1e-9, 128*ulp(max(va, va1, vb, vb1)), 1e-7*max(abs(da), abs(db)))
    if abs(da-db) > tol:
        return False
    # Equal volume alone would mistake a relocated cut for the same cut.
    for x, y in zip(_delta(a, a1, group), _delta(b, b1, group)):
        vx, vy = x.Volume, y.Volume
        eps = max(tol, 1e-7*max(vx, vy))
        if abs(vx-vy) > eps:
            return False
        if max(vx, vy) > eps and abs(max(vx, vy)-x.common(y).Volume) > eps:
            return False
    return True


def run(data):
    """Return original tree ids in build order without modifying the project."""
    if not isinstance(data, dict) or not isinstance(data.get("id"), str):
        raise ValueError("Bağımlıları bulunacak unsuru seçin.")
    model = parts.validate(data.get("model"))
    events = list(treeops.ordered(model))
    key = data["id"]
    pos = next((i for i, event in enumerate(events) if _id(event) == key), None)
    if pos is None:
        raise ValueError("Seçili unsur parça geçmişinde bulunamadı.")
    ids, skipped = [key], []
    # cad.validate guarantees disjoint cuts in the initial stock batch.
    # Preserve its compound boolean and edge numbering on both branches.
    # Later stock cuts still need individual tests against the current body.
    first = next((i for i, event in enumerate(events) if event[0] != "features"), len(events))
    grouped = pos < first
    if grouped:
        prefix = events[:pos]+events[pos+1:first]
        group, index, row = events[pos]
        selected = events[:first]
        selected[pos] = group, index, dict(row, node={})
    else:
        prefix = events[:pos]
    with ExitStack() as stack:
        try:
            b = _prefix(stack, model, prefix)
            if not grouped:
                a = _prefix(stack, model, prefix)
        except Exception as exc:
            raise ValueError(f"Önceki unsurlar oluşturulamadı. {exc}") from None
        try:
            a = _prefix(stack, model, selected) if grouped else _Trial(a).apply(events[pos])
        except Exception as exc:
            raise ValueError(f"Seçili unsur etkinleştirilemedi. Önceki unsurları kontrol edin. {exc}") from None
        zones = None if events[pos][0] == "finishing" else [a.Tool.Shape.BoundBox]
        for event in events[max(first, pos+1):]:
            ident = _id(event)
            left = _Trial(a)
            try:
                a1 = left.apply(event)
            except ValueError:
                left.discard()
                skipped.append(ident)
                continue
            right = _Trial(b)
            try:
                b1 = right.apply(event)
            except ValueError:
                dependent = True
            else:
                try:
                    dependent = not _same_change(a, a1, b, b1, event, zones)
                except Exception as exc:
                    raise ValueError(f"{ident} unsurunun malzeme değişimi karşılaştırılamadı. {exc}") from None
            if dependent:
                ids.append(ident)
                right.discard()
                a = a1
                if event[0] == "finishing":
                    zones = None
                elif zones is not None:
                    zones.append(a.Tool.Shape.BoundBox)
            elif event[2].get("node", {}).get("off"):
                # Unrelated disabled steps must not become artificial parents.
                left.discard()
                right.discard()
            else:
                a, b = a1, b1
    return {"ids": ids, "skipped": skipped}
