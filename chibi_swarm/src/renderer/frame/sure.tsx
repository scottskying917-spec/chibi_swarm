import { tr } from '../../words/tr.ts';

/** Asked before something is taken away for good. It stands in a `Popover`. */
export const Sure = ({ asks, says, does, onDo, onClose }: { asks: string; says: string; does: string; onDo(): void; onClose(): void }): React.JSX.Element => (
  <div className="tab-sure" role="group">
    <p className="tab-sure-words">{asks}</p>
    <p className="popover-note">{says}</p>
    <div className="tab-sure-row">
      <button
        type="button"
        className="btn btn-reject btn-small"
        onClick={() => {
          onClose();
          onDo();
        }}
      >
        {does}
      </button>
      <button type="button" className="btn btn-plain btn-small" data-first="" onClick={onClose}>
        {tr`取消`}
      </button>
    </div>
  </div>
);
