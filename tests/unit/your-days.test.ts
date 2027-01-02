// One day-by-day view (owner, 2027-01-02): "we need one day by day where the
// user can review and edit all of the experiences, events, meals of the day —
// it cannot be in multiple places; it has to be intuitive."
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../../components/reach-app.jsx', import.meta.url), 'utf8');

test('the days are in one place: no second "To book" list, no separate edit screen', () => {
  assert.doesNotMatch(app, /<div className="sl">To book<\/div>/, 'the duplicate list is gone');
  assert.doesNotMatch(app, /In your list to book above/);
  assert.doesNotMatch(app, /function EditItineraryScreen\(/);
  assert.doesNotMatch(app, /push\("editItinerary"/);
  assert.match(app, /bookings:"Your days"/, 'the tab says what it is');
  assert.match(app, /<div className="sl">Booked so far<\/div>/, 'only how far along it is, above the days');
});

test('a line that needs booking carries its own button, on its day', () => {
  assert.match(app, /:trackedOf\(item\)&&!booked\n\s*\?lineActions\(trackedOf\(item\)\)/);
  const actions = app.slice(app.indexOf('const lineActions=(t)=>{'), app.indexOf('const lineActions=(t)=>{') + 4000);
  assert.match(actions, /<TableReserve /);
  assert.match(actions, /<ItemActions item=\{item\}/);
  assert.match(actions, /<HoldToggle /);
  assert.match(actions, /Not booked after all/);
});

test('a table is offered, never required', () => {
  assert.match(app, /t\.optional\?"Optional — reserve a table if you'd like one"/);
  assert.match(app, /item\.type==="restaurant"\n\s*\?<span className="pill pill-m">Table optional<\/span>/);
  assert.match(app, /\{status&&\(t\.done\|\|t\.who==="reach"\)&&<div/, 'the status line never repeats the pill');
});

test('every line can be changed, re-timed or taken off where it is, and every day added to', () => {
  assert.match(app, /const ChangeLink=\(\{item\}\)=>\(mayChange\(item\)\|\|mayEdit\(item\)\)\?/, 'any line, not only places');
  assert.match(app, /\{!\(trackedOf\(item\)\?\.done\)&&<ChangeLink item=\{item\}\/>\}/);
  const sheet = app.slice(app.indexOf('function ChangeSheet('), app.indexOf('function ChangeSheet(') + 30000);
  assert.match(sheet, /Take this off the day/);
  assert.match(sheet, /<div className="sl" style=\{\{marginBottom:6\}\}>When<\/div>/);
  assert.match(app, /canEdit=\{mayEdit\(changing\)&&!bookingFor\(changing,planBookings\)&&!trackedOf\(changing\)\?\.done\}/, 'nothing booked is deleted — it is cancelled');
  assert.match(app, /\+ Add something to this day/);
  assert.match(app, /function AddLine\(\{day,onAdd,onCancel\}\)/);
  // The hook sits above the screen's early return.
  const start = app.indexOf('function PlanDetailScreen(');
  assert.ok(app.indexOf('const [addingDay,setAddingDay]=useState(null);', start) < app.indexOf('if(!plan||!group)return <NotLoaded', start));
});
