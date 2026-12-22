using UnrealBuildTool;

public class GalacticInvasionTarget : TargetRules
{
	public GalacticInvasionTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Game;
		DefaultBuildSettings = BuildSettingsVersion.Latest;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("GalacticInvasion");
	}
}
