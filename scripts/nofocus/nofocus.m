// Dev tool, not shipped: a JVM agent that keeps a GLFW game window (1.13 to 1.21) from taking
// focus on macOS.
//
//   java -agentpath:/path/to/libnofocus.dylib ...
//
// GLFW calls -[NSApplication activateIgnoringOtherApps:] and makeKeyAndOrderFront: when it
// opens the window, which pulls it in front of whatever you're typing in, and keys typed there
// then reach the game. This library is loaded before the game starts and turns those calls into
// no-ops: the app runs as an accessory (no Dock icon, never made active by itself), and windows
// are ordered in without becoming key. SWOOP_NOFOCUS_DEBUG=1 logs each blocked call.
//
// For LWJGL 2 (1.8.9 and older) this isn't enough: AWT activates the app at startup, before
// any window. Pass -Dapple.awt.UIElement=true instead (checked with `lsappinfo front`: the game
// never becomes the front app). Build: scripts/nofocus/build.sh.
#import <AppKit/AppKit.h>
#import <objc/message.h>
#import <objc/runtime.h>

static int swoop_debug;

static void swoop_noop(id self, SEL cmd, ...) {
	(void)self;
	if (swoop_debug) {
		fprintf(stderr, "[nofocus] blocked %s\n", sel_getName(cmd));
	}
}

static BOOL (*swoop_originalPolicy)(id, SEL, NSApplicationActivationPolicy);

static BOOL swoop_setPolicy(id self, SEL cmd, NSApplicationActivationPolicy policy) {
	(void)policy;
	return swoop_originalPolicy(self, cmd, NSApplicationActivationPolicyAccessory);
}

static void swoop_orderIn(id self, SEL cmd, id sender) {
	(void)cmd;
	// orderFront: without making the window key (key status in an inactive app is harmless,
	// but some toolkits activate the app when their window becomes key).
	((void (*)(id, SEL, id))objc_msgSend)(self, @selector(orderFrontRegardless), sender);
}

static void replace(Class cls, SEL sel, IMP imp) {
	Method m = class_getInstanceMethod(cls, sel);
	if (m) {
		method_setImplementation(m, imp);
	}
}

__attribute__((constructor)) static void swoop_nofocus(void) {
	swoop_debug = getenv("SWOOP_NOFOCUS_DEBUG") != NULL;
	if (swoop_debug) {
		fprintf(stderr, "[nofocus] loaded\n");
	}
	Class app = objc_getClass("NSApplication");
	replace(app, @selector(activateIgnoringOtherApps:), (IMP)swoop_noop);
	replace(app, NSSelectorFromString(@"activate"), (IMP)swoop_noop);
	replace(app, @selector(unhide:), (IMP)swoop_noop);
	replace(app, @selector(unhideWithoutActivation), (IMP)swoop_noop);
	Method policy = class_getInstanceMethod(app, @selector(setActivationPolicy:));
	if (policy) {
		swoop_originalPolicy = (BOOL (*)(id, SEL, NSApplicationActivationPolicy))method_setImplementation(policy, (IMP)swoop_setPolicy);
	}
	replace(objc_getClass("NSRunningApplication"), @selector(activateWithOptions:), (IMP)swoop_noop);
	Class win = objc_getClass("NSWindow");
	replace(win, @selector(makeKeyAndOrderFront:), (IMP)swoop_orderIn);
	replace(win, @selector(makeKeyWindow), (IMP)swoop_noop);
	replace(win, @selector(makeMainWindow), (IMP)swoop_noop);
}

// A JVMTI agent only needs this entry point; the work happens in the constructor above.
__attribute__((visibility("default"))) int Agent_OnLoad(void *vm, char *options, void *reserved) {
	(void)vm;
	(void)options;
	(void)reserved;
	return 0;
}
