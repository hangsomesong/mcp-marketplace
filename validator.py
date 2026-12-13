"""Local read-only benchmark for simulated providers. No orders or billing."""
import hashlib
import json
import logging
import random
import secrets
import time
from collections import defaultdict

INTERVAL = 300
TASKS = 200


def score(requests, completed, correct):
    if not 0 <= correct <= completed <= requests:
        raise ValueError('Invalid validator counts')
    accuracy = correct / completed if completed else 0
    success = completed / requests if requests else 0
    eligible = bool(completed and 100 * correct >= 95 * completed)
    points = 40 * accuracy + 25 * success
    return dict(requests=requests, completed=completed, correct=correct,
                accuracy=round(100 * accuracy, 2) if completed else None,
                success=round(100 * success, 2) if requests else None,
                points=round(points, 4), qualified=eligible)


def challenges(seed, category):
    # Shared synthetic records per category. Return IDs within inclusive bounds.
    rng = random.Random(f'{seed}:{category}')
    for _ in range(TASKS):
        records = tuple(rng.sample(range(100), 12))
        low, high = sorted(rng.sample(range(100), 2))
        expected = sorted(i for i, value in enumerate(records) if low <= value <= high)
        yield (records, low, high), expected


def simulated_provider(uid, seed):
    # Simulate independent availability and answer faults, never user traffic.
    profile = hashlib.sha256(uid.encode()).digest()
    rng = random.Random(f'{seed}:{uid}:provider')

    def query(records, low, high):
        if rng.random() < (profile[0] % 6) / 100:
            raise TimeoutError()
        ids = {i for i, value in enumerate(records) if low <= value <= high}
        if rng.random() < (profile[1] % 9) / 100:
            ids.symmetric_difference_update([0])
        return sorted(ids)
    return query


def probe(tasks, query):
    requests = completed = correct = 0
    for args, expected in tasks:
        requests += 1
        try:
            result = query(*args)
        except OSError:
            continue
        if not isinstance(result, list) or any(type(i) is not int for i in result):
            continue
        completed += 1
        correct += result == expected
    return score(requests, completed, correct)


def run_round(providers, seed=None, factory=simulated_provider):
    seed = secrets.randbits(48) if seed is None else seed
    groups = defaultdict(list)
    for row in providers:
        if not row.get('local'):
            groups[row['category']].append(row['id'])
    results = {}
    checked = int(time.time())
    for category, ids in groups.items():
        tasks = list(challenges(seed, category))
        for uid in ids:
            results[uid] = dict(probe(tasks, factory(uid, seed)), seed=seed, checked=checked)
        total = sum(results[k]['points'] for k in ids if results[k]['qualified'])
        for uid in ids:
            m = results[uid]
            m['weight'] = m['points'] / total if total and m['qualified'] else 0
    return results


def refresh(seed=None):
    from engine import SEEDS, database
    results = run_round(SEEDS, seed)
    with database() as db:
        db.execute('INSERT OR REPLACE INTO validation VALUES (1,?)', (json.dumps(results),))
    return results


def periodic():
    while True:
        time.sleep(INTERVAL)
        try:
            refresh()
        except Exception:
            logging.exception('Validator failed. Retaining last complete round.')


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--seed', type=int)
    args = parser.parse_args()
    print(json.dumps(refresh(args.seed), indent=2))
