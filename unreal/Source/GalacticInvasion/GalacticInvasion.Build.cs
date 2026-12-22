using UnrealBuildTool;

public class GalacticInvasion : ModuleRules
{
	public GalacticInvasion(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		// La simulación es C++ estándar: cada .cpp se compila por separado, igual que en las pruebas.
		bUseUnity = false;
		PrivateIncludePaths.Add(ModuleDirectory);
		PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "InputCore" });
	}
}
