import readline from 'node:readline';
import { Writable } from 'node:stream';

/** Asks several questions in one session without echoing the answers (for passwords). */
export function promptHidden(questions) {
  let muted = false;
  const output = new Writable({
    write(chunk, encoding, callback) {
      if (!muted) process.stdout.write(chunk, encoding);
      callback();
    }
  });
  const rl = readline.createInterface({ input: process.stdin, output, terminal: Boolean(process.stdin.isTTY) });
  const answers = [];
  return new Promise((resolve, reject) => {
    rl.on('close', () => (answers.length === questions.length ? resolve(answers) : reject(new Error('Input ended early.'))));
    const ask = () => {
      if (answers.length === questions.length) return rl.close();
      muted = false;
      rl.question(questions[answers.length], answer => {
        process.stdout.write('\n');
        answers.push(answer);
        ask();
      });
      muted = true;
    };
    ask();
  });
}
