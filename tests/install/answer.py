"""Runs a command in a terminal and answers its questions: answer.py answers.json command...

The answers are a list of [text to wait for, answer], in order. Exits as the command does, or with 90
when a question never comes."""

import json, os, pty, select, sys, time

answers = json.load(open(sys.argv[1]))
pid, fd = pty.fork()
if pid == 0:
    os.execvp(sys.argv[2], sys.argv[2:])

seen, deadline = "", time.time() + 400
while time.time() < deadline:
    if select.select([fd], [], [], 1)[0]:
        try:
            chunk = os.read(fd, 4096).decode(errors="replace")
        except OSError:
            break
        if not chunk:
            break
        sys.stdout.write(chunk)
        sys.stdout.flush()
        seen += chunk
    if answers and answers[0][0] in seen:
        seen = seen.split(answers[0][0], 1)[1]
        time.sleep(0.3)
        os.write(fd, (answers.pop(0)[1] + "\n").encode())
else:
    print("\nTimed out waiting for:", answers[:1])
    os.kill(pid, 9)
    sys.exit(90)

status = os.waitstatus_to_exitcode(os.waitpid(pid, 0)[1])
if answers and status == 0:
    print("\nNever asked:", answers)
    status = 90
sys.exit(status)
