#include "GICameraPawn.h"

#include "Camera/CameraComponent.h"

AGICameraPawn::AGICameraPawn()
{
	Camera = CreateDefaultSubobject<UCameraComponent>(TEXT("Camera"));
	RootComponent = Camera;
	Camera->SetFieldOfView(75);

	// Exposición fija: en el espacio, la automática quemaría las naves sobre el fondo negro.
	FPostProcessSettings& Post = Camera->PostProcessSettings;
	Post.bOverride_AutoExposureMethod = true;
	Post.AutoExposureMethod = AEM_Manual;
	Post.bOverride_AutoExposureApplyPhysicalCameraExposure = true;
	Post.AutoExposureApplyPhysicalCameraExposure = false;
	Post.bOverride_AutoExposureBias = true;
	Post.AutoExposureBias = 0;
	Post.bOverride_BloomIntensity = true;
	Post.BloomIntensity = 0.6f;
	Post.bOverride_MotionBlurAmount = true;
	Post.MotionBlurAmount = 0;
}
