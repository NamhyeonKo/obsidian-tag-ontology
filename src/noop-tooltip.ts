// No-op replacement for float-tooltip (bundled via force-graph) so no runtime <style> or stray tooltip DOM is injected.
export default class NoopTooltip {
  content() { return this; }
}
