package com.bodega95.backend.user.repository;

import com.bodega95.backend.user.entity.UserProfileImage;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface UserProfileImageRepository extends JpaRepository<UserProfileImage, UUID> {
}
