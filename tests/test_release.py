import pytest

from swaptest import __version__
from swaptest.adapters import build_target
from swaptest.cli import main


def test_init_creates_a_passing_suite_and_never_overwrites(tmp_path):
    path = str(tmp_path / "starter.yaml")
    assert main(["--init", path]) == 0
    assert main([path]) == 0
    assert main(["--init", path]) == 2


def test_missing_suite_and_version(capsys):
    with pytest.raises(SystemExit):
        main([])
    with pytest.raises(SystemExit):
        main(["--version"])
    assert __version__ in capsys.readouterr().out


def test_bad_key_is_not_echoed(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "secret\nvalue")
    ask = build_target({"type": "openai", "model": "m"})
    with pytest.raises(ValueError) as error:
        ask("q", "c")
    assert "secret" not in str(error.value)
