import ExpoModulesCore
import UIKit

// Under a large title a list's top is at minus adjustedContentInset, which RN's scrollTo ignores.
public class ListScrollModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ListScroll")

    // y is measured from the top of the content, so 0 is the list's top below the header.
    AsyncFunction("scrollTo") { (tag: Int, y: Double, animated: Bool) in
      guard let view = self.appContext?.findView(withTag: tag, ofType: UIView.self),
            let scrollView = Self.scrollView(in: view) else { return }
      let inset = scrollView.adjustedContentInset
      let bottom = max(scrollView.contentSize.height + inset.bottom - scrollView.bounds.height, -inset.top)
      let offset = CGPoint(x: scrollView.contentOffset.x, y: min(CGFloat(y) - inset.top, bottom))
      scrollView.setContentOffset(offset, animated: animated)
    }.runOnQueue(.main)
  }

  private static func scrollView(in view: UIView) -> UIScrollView? {
    if let scrollView = view as? UIScrollView { return scrollView }
    return view.subviews.lazy.compactMap { scrollView(in: $0) }.first
  }
}
