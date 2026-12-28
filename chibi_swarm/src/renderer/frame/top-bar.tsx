import { BarScene } from './bar-scene.tsx';
import { ProjectTabs, type ProjectTabsProps } from './project-tabs.tsx';
import { SettingsMenu, type SettingsMenuProps } from './settings-menu.tsx';
import { tr } from '../../words/tr.ts';

/**
 * The bar along the top of the window: the scenery of the room shown behind it, the projects as tabs, the button that
 * opens the 「試玩」 drawer, and the gear.
 */
export type TopBarProps = {
  /** The style of the room shown. */
  style: string;
  tabs: ProjectTabsProps;
  tryoutOpen: boolean;
  onTryout(open: boolean): void;
  settings: SettingsMenuProps;
};

/** The bar, left to right: the projects' tabs, then at the far right 「試玩」 and the gear. */
export function TopBar(props: TopBarProps): React.JSX.Element {
  return (
    <>
      <BarScene style={props.style} />
      <div className="bar">
        <ProjectTabs {...props.tabs} />
        <button type="button" className="bar-chip" aria-pressed={props.tryoutOpen} onClick={() => props.onTryout(!props.tryoutOpen)}>
          {tr`試玩`}
        </button>
        <SettingsMenu {...props.settings} />
      </div>
    </>
  );
}
