/* eslint-disable no-console */
const inquirer = require('inquirer');
const { resolve } = require('path');
const { spawn } = require('child_process');

function defaults() {
  process.env.DEBUG = 'false';
}

function usage() {
  console.log(
    [
      'Pushing to main builds images and updates SaaS stage.',
      'For koku-ui-hccm / koku-ui-ros / all (app-interface): creates an MR that deploys',
      'app-interface prod from each app Quay latest SHA (fork update optional).',
      'If Quay labels are unavailable, you will be asked whether to fall back to tip of main.',
      'For koku-ui-onprem: clones koku-service-operator, pushes a Release YAML to your',
      'fork, then prompts separately for PR creation vs oc apply (no app-interface MR).\n',
    ].join('\n')
  );
}

function appendArg(name, flag) {
  process.env[name] = [process.env[name], flag].filter(Boolean).join(' ');
}

async function setConfig() {
  return inquirer
    .prompt([
      {
        type: 'list',
        name: 'appEnv',
        message: 'Which app do you want to release?',
        choices: ['koku-ui-hccm', 'koku-ui-ros', 'koku-ui-onprem', 'all (app-interface)'],
      },
      {
        name: 'updateForkMaster',
        message: "Do you want to update your app-interface fork's master?",
        type: 'confirm',
        default: true,
        when: answers => answers.appEnv !== 'koku-ui-onprem',
      },
      {
        name: 'updateOperatorForkMain',
        message: "Do you want to update your koku-service-operator fork's main?",
        type: 'confirm',
        default: true,
        when: answers => answers.appEnv === 'koku-ui-onprem',
      },
      {
        name: 'debug',
        message: 'Do you want to debug?',
        type: 'confirm',
        default: false,
      },
    ])
    .then(answers => {
      const { appEnv, debug, updateForkMaster, updateOperatorForkMain } = answers;
      process.env.DEBUG = debug.toString();
      process.env.APP_ENV = appEnv;

      if (appEnv === 'koku-ui-onprem') {
        if (updateOperatorForkMain) {
          appendArg('OPERATOR_FORK_ARG', '-u');
        }
        return;
      }

      const isHccm = appEnv === 'koku-ui-hccm' || appEnv === 'all (app-interface)';
      const isRos = appEnv === 'koku-ui-ros' || appEnv === 'all (app-interface)';

      if (updateForkMaster) {
        appendArg('FORK_ARG', '-u');
      }
      if (isHccm) {
        appendArg('HCCM_ARG', '-s');
      }
      if (isRos) {
        appendArg('ROS_ARG', '-t');
      }
    });
}

async function run() {
  defaults();
  usage();

  await setConfig();

  const allArgs = [];
  if (process.env.DEBUG === 'true') {
    allArgs.push('-x');
  }

  if (process.env.APP_ENV === 'koku-ui-onprem') {
    allArgs.push('release-service-operator.sh');
    const operatorArgs = (process.env.OPERATOR_FORK_ARG || '').split(/\s+/).filter(Boolean);
    allArgs.push(...operatorArgs);
  } else {
    allArgs.push('release-app-interface.sh');
    const argVars = ['HCCM_ARG', 'ROS_ARG', 'FORK_ARG'];
    const deploymentArgs = argVars.flatMap(v => (process.env[v] || '').split(/\s+/)).filter(Boolean);
    allArgs.push(...deploymentArgs);
  }

  spawn('sh', allArgs, {
    stdio: 'inherit',
    cwd: resolve(__dirname, '.'),
  });
}

try {
  run();
} catch (error) {
  console.error(error);
  process.exit(1);
}
