import sys
import types


class _ChainStub:
    def __getattr__(self, _name):
        return lambda *a, **kw: self


class _AppStub:
    def __init__(self, *a, **kw):
        pass

    def function(self, *a, **kw):
        return lambda fn: fn


class _VolumeStub:
    @staticmethod
    def from_name(*a, **kw):
        return None


class _ImageStub:
    @staticmethod
    def debian_slim(*a, **kw):
        return _ChainStub()


_modal_stub = types.ModuleType("modal")
_modal_stub.App = _AppStub
_modal_stub.Volume = _VolumeStub
_modal_stub.Image = _ImageStub
_modal_stub.asgi_app = lambda *a, **kw: (lambda fn: fn)
sys.modules["modal"] = _modal_stub

from modal_app import fastapi_app  # noqa: E402

app = fastapi_app()