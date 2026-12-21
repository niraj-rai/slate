/**
 * The English interface text: the source every other language translates, and the fallback for
 * anything a translation leaves out. Each namespace lives in its own file with prefixed keys.
 */
import common from './common';
import loading from './loading';
import menu from './menu';
import toolbar from './toolbar';
import canvas from './canvas';
import app from './app';
import style from './style';
import library from './library';
import frames from './frames';
import themes from './themes';
import templates from './templates';
import dialogs from './dialogs';
import boards from './boards';
import cloud from './cloud';
import share from './share';
import sharing from './sharing';
import embed from './embed';
import copilot from './copilot';
import onboarding from './onboarding';
import help from './help';
import code from './code';
import lint from './lint';
import commands from './commands';
import live from './live';
import a11y from './a11y';
import anim from './anim';
import account from './account';
import aiSettings from './aiSettings';
import kc from './kc';
import parts from './parts';
import rich from './rich';
import legend from './legend';
import convert from './convert';

const en = {
  ...common,
  ...loading,
  ...menu,
  ...toolbar,
  ...canvas,
  ...app,
  ...style,
  ...library,
  ...frames,
  ...themes,
  ...templates,
  ...dialogs,
  ...boards,
  ...cloud,
  ...share,
  ...sharing,
  ...embed,
  ...copilot,
  ...onboarding,
  ...help,
  ...code,
  ...convert,
  ...lint,
  ...commands,
  ...live,
  ...a11y,
  ...anim,
  ...account,
  ...aiSettings,
  ...kc,
  ...parts,
  ...rich,
  ...legend,
};

export default en;
