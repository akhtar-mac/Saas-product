/**
 * Staff hidden from pickers & directories (ex-employees).
 * Rows stay in the DB — they just don't appear in staff lists,
 * assign dropdowns, HRMS rosters or the employees directory.
 * Match is by email (lowercase) so both `users` and `staff_users`
 * copies of the same person are covered.
 */
export const HIDDEN_STAFF_EMAILS = new Set([
  'sneha.etaxwala@gmail.com', // Sneha Muley
  'shubhangi.etaxwala@gmail.com', // Shubhangi Gaikwad
  'sb@gmail.com', // Shailesh Bhagwat Assistant
  'sbos@gmail.com', // Shailesh Bhagwat OS
  'danish.etaxwala@gmail.com', // Sakshi Kulkarni
  'rushikesh.etaxwala@gmail.com', // Rushikesh Palaskar
  'siddheshwar.etaxwala@gmail.com', // Neha Kulkarni
  'maurvishadvisors@gmail.com', // CS Heena Agrawal
  'hemant.etaxwala@gmail.com', // CA Hemant Khandkhule
  'kiranv.etaxwala@gmail.com', // Ashish Waware
  'pratiksha.etaxwala@gmail.com', // Vikas Motale
]);

export function isHiddenStaff(email: unknown): boolean {
  return typeof email === 'string' && HIDDEN_STAFF_EMAILS.has(email.trim().toLowerCase());
}
