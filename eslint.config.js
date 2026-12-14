import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', '.backups/**/*', 'windows-agent/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
