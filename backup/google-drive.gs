// Copies all records of the billing website into your Google Drive every 6 hours.
// This runs inside your own Google account, at script.google.com.
//   1. Run "start" once. It shows a secret key. Save that key in Vercel as BACKUP_KEY and redeploy.
//   2. Run "backup" once to check that a file appears in the Drive folder "Krupa backup".
// If a copy fails, Google sends you an email.

const WEBSITE = 'https://krupa-commercial.vercel.app';
const FOLDER = 'Krupa backup';
const KEEP_DAYS = 60;

function start() {
  const saved = PropertiesService.getScriptProperties();
  if (!saved.getProperty('key')) saved.setProperty('key', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  ScriptApp.getProjectTriggers().forEach(trigger => ScriptApp.deleteTrigger(trigger));
  ScriptApp.newTrigger('backup').timeBased().everyHours(6).create();
  console.log('Your BACKUP_KEY for Vercel (keep it secret): ' + saved.getProperty('key'));
}

function backup() {
  const tables = {};
  ask('').tables.forEach(table => {
    tables[table] = [];
    let from = 0;
    while (from !== null) {
      const part = ask('?table=' + table + '&from=' + from);
      tables[table].push(...part.rows);
      from = part.next;
    }
  });
  const now = new Date();
  const name = 'krupa-backup-' + Utilities.formatDate(now, 'Asia/Kolkata', 'yyyy-MM-dd-HHmm') + '.json';
  const folder = backupFolder();
  folder.createFile(name, JSON.stringify({ made: now.toISOString(), tables: tables }), 'application/json');

  // Only after the new copy is safe: old copies go to the Drive bin.
  const oldest = now.getTime() - KEEP_DAYS * 24 * 60 * 60 * 1000;
  const files = folder.getFiles();
  while (files.hasNext()) {
    const file = files.next();
    if (file.getName().startsWith('krupa-backup-') && file.getDateCreated().getTime() < oldest) file.setTrashed(true);
  }
  console.log('Saved ' + name + ': ' + Object.keys(tables).map(t => t + ' ' + tables[t].length).join(', '));
}

function ask(query) {
  const key = PropertiesService.getScriptProperties().getProperty('key');
  if (!key) throw new Error('Run "start" first.');
  const answer = UrlFetchApp.fetch(WEBSITE + '/api/backup' + query, { headers: { Authorization: 'Bearer ' + key }, muteHttpExceptions: true });
  if (answer.getResponseCode() === 401) throw new Error('The key is not the same as BACKUP_KEY in Vercel, or Vercel was not redeployed after you added it.');
  if (answer.getResponseCode() !== 200) throw new Error('The website could not give the records (' + answer.getResponseCode() + ').');
  return JSON.parse(answer.getContentText());
}

function backupFolder() {
  const saved = PropertiesService.getScriptProperties();
  const id = saved.getProperty('folder');
  if (id) {
    try {
      const folder = DriveApp.getFolderById(id);
      if (!folder.isTrashed()) return folder;
    } catch (error) { console.log('The old folder is gone, so a new one is made.'); }
  }
  const folder = DriveApp.createFolder(FOLDER);
  saved.setProperty('folder', folder.getId());
  return folder;
}
