"""Bake UAL world-space rotation deltas onto the native female rest skeleton.
Run with the original UAL1_Standard.glb and unretargeted hero.glb as inputs.
"""
import json
import struct
import sys
from pathlib import Path

import numpy as np


def load(path):
    data = bytearray(Path(path).read_bytes())
    size = struct.unpack_from('<I', data, 12)[0]
    return json.loads(data[20:20+size]), memoryview(data)[28+size:], data


def multiply(a, b):
    xyz = a[..., :3]*b[..., 3:] + b[..., :3]*a[..., 3:] + np.cross(a[..., :3], b[..., :3])
    w = a[..., 3:]*b[..., 3:] - np.sum(a[..., :3]*b[..., :3], axis=-1, keepdims=True)
    return np.concatenate((xyz, w), axis=-1)


def inverse(q):
    return q * [-1, -1, -1, 1]


def frames(doc):
    result = {}
    def visit(index, parent):
        node = doc['nodes'][index]
        local = np.array(node.get('rotation', [0., 0., 0., 1.]))
        local /= np.linalg.norm(local)
        world = multiply(parent, local)
        result[node['name']] = parent, local, world
        for child in node.get('children', []):
            visit(child, world)
    for root in doc['scenes'][0]['nodes']:
        visit(root, np.array([0., 0., 0., 1.]))
    return result


source = frames(load(sys.argv[1])[0])
doc, binary, data = load(sys.argv[2])
target = frames(doc)
seen = set()
for clip in doc['animations']:
    if clip['name'] == 'Crouch_Idle_Loop':
        continue
    for channel in clip['channels']:
        track = channel['target']
        if track['path'] != 'rotation':
            continue
        name = doc['nodes'][track['node']]['name']
        index = clip['samplers'][channel['sampler']]['output']
        assert index not in seen
        seen.add(index)
        accessor = doc['accessors'][index]
        view = doc['bufferViews'][accessor['bufferView']]
        offset = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
        keys = np.ndarray((accessor['count'], 4), '<f4', binary, offset)
        sp, sl, sw = source[name]
        tp, tl, tw = target[name]
        left = multiply(inverse(tp), sp)
        right = multiply(inverse(sw), tw)
        def convert(q):
            return multiply(multiply(left, q), right)
        np.testing.assert_allclose(convert(sl), tl, atol=1e-6)
        keys[:] = convert(keys)
        keys /= np.linalg.norm(keys, axis=1, keepdims=True)
        assert np.isfinite(keys).all()
print(len(seen), 'rotation tracks verified')
Path(sys.argv[3]).write_bytes(data)
