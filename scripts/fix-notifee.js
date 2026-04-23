const fs = require('fs');
const path = require('path');

const notifeeBuildGradle = path.join(
  __dirname,
  '..',
  'node_modules',
  '@notifee',
  'react-native',
  'android',
  'build.gradle'
);

if (fs.existsSync(notifeeBuildGradle)) {
  let contents = fs.readFileSync(notifeeBuildGradle, 'utf8');
  let modified = false;

  // Pin version from '+' to exact local version
  if (contents.includes("version: '+'")) {
    contents = contents.replace("version: '+'", "version: '202108261754'");
    modified = true;
  }

  // Revert any flatDir changes if present
  if (contents.includes('flatDir')) {
    contents = contents.replace(/\s*flatDir\s*\{[^}]*\}\n/g, '');
    modified = true;
  }
  if (contents.includes("core-202108261754', ext: 'aar'")) {
    contents = contents.replace(
      "implementation(name: 'core-202108261754', ext: 'aar')",
      "implementation(group: 'app.notifee', name:'core', version: '202108261754')"
    );
    modified = true;
  }

  if (modified) {
    fs.writeFileSync(notifeeBuildGradle, contents);
    console.log('Patched @notifee/react-native: pinned core version to 202108261754');
  } else {
    console.log('@notifee/react-native already patched');
  }
} else {
  console.log('notifee build.gradle not found, skipping patch');
}
