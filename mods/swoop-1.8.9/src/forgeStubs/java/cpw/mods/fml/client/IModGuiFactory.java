package cpw.mods.fml.client;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.Screen;

import java.util.List;
import java.util.Set;

/**
 * Compile-only stand-in for Forge 1.7.10's {@code IModGuiFactory} (the same as 1.8.9's) (never packaged; Forge provides
 * the real one). Written with yarn names: the remap step turns them into Forge's.
 */
public interface IModGuiFactory {
	void initialize(MinecraftClient client);

	Class<? extends Screen> mainConfigGuiClass();

	Set<RuntimeOptionCategoryElement> runtimeGuiCategories();

	RuntimeOptionGuiHandler getHandlerFor(RuntimeOptionCategoryElement element);

	interface RuntimeOptionGuiHandler {
		void addWidgets(List<?> widgets, int x, int y, int w, int h);

		void paint(int x, int y, int w, int h);

		void actionCallback(int actionId);

		void close();
	}

	class RuntimeOptionCategoryElement {
		public final String parent;
		public final String child;

		public RuntimeOptionCategoryElement(String parent, String child) {
			this.parent = parent;
			this.child = child;
		}
	}
}
